/**
 * Ideas study ج-12 — the shopper's record at THIS store's door, shown beside each order so the
 * merchant knows which cash-on-delivery order deserves a confirmation call. Keyed on the
 * per-store customer row's normalised phone (ق-201 shadow rows included), so one store never
 * sees what the phone did at another. Counts only; the phone never leaves this query.
 *
 *   orders    — every order of that phone at this store (this one included), but for those its
 *               owner said are not his (ق-515)
 *   delivered — orders that reached «completed» (a later return does not undo the hand-over)
 *   refused   — parcels turned back AT THE DOOR: out_for_delivery → returned
 *
 * Informational only: nothing is blocked on it.
 */
import { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { orderForStore } from "../order-lifecycle.service.js";
import { BUYER_ACCOUNT, hasAccount } from "./buyer-account.js";
import { contactOf, currentMarks } from "./contact-marks.js";
import { reliabilityForOrder } from "./customer-reliability.js";
import { notDisputed, numberMarks } from "./number-marks.js";
import { firstPictures, withPicture } from "./line-pictures.js";

type DeliveryRecord = { orders: number; delivered: number; refused: number };

type Row = { order_id: string; orders: number; delivered: number; refused: number };

/** One read for a page of orders; an order with no customer row gets no record. */
async function deliveryRecords(
  storeId: string,
  orderIds: string[]
): Promise<Map<string, DeliveryRecord>> {
  if (orderIds.length === 0) return new Map();
  const db = await dbForStore(storeId);
  const ids = Prisma.join(orderIds.map((id) => Prisma.sql`${id}::uuid`));
  const rows = await db.$queryRaw<Row[]>`
    WITH page AS (
      SELECT o.id AS order_id, c.phone_normalized AS phone
      FROM store_orders o
      JOIN customers c ON c.id = o.customer_id AND c.store_id = o.store_id
      WHERE o.store_id = ${storeId}::uuid AND o.id IN (${ids}) AND c.phone_normalized IS NOT NULL
    ), history AS (
      SELECT c.phone_normalized AS phone,
        COUNT(DISTINCT o.id)::int AS orders,
        COUNT(DISTINCT e.order_id) FILTER (WHERE e.to_status = 'completed')::int AS delivered,
        COUNT(DISTINCT e.order_id) FILTER (
          WHERE e.from_status = 'out_for_delivery' AND e.to_status = 'returned'
            AND o.fulfilment <> 'pickup'
        )::int AS refused
      FROM customers c
      JOIN store_orders o ON o.customer_id = c.id AND o.store_id = c.store_id
      LEFT JOIN order_status_events e ON e.order_id = o.id AND e.store_id = o.store_id
      WHERE c.store_id = ${storeId}::uuid AND c.phone_normalized IN (SELECT phone FROM page)
        AND ${notDisputed}
      GROUP BY c.phone_normalized
    )
    SELECT page.order_id, history.orders, history.delivered, history.refused
    FROM page JOIN history ON history.phone = page.phone`;
  return new Map(
    rows.map((row) => [
      row.order_id,
      { orders: row.orders, delivered: row.delivered, refused: row.refused },
    ])
  );
}

/** Who placed an order, through his per-store customer row: his phone, and if he has an account. */
async function buyerOf(storeId: string, orderId: string) {
  const db = await dbForStore(storeId);
  const order = await db.storeOrder.findFirst({
    where: { id: orderId, storeId },
    select: { customer: { select: { phoneNormalized: true, ...BUYER_ACCOUNT } } },
  });
  const buyer = order?.customer;
  return { phone: buyer?.phoneNormalized ?? null, buyerHasAccount: !!buyer && hasAccount(buyer) };
}

/**
 * The record for one order (its detail page), or null when the order has no customer phone.
 * Three counts on the same definitions as the page query above; the integration test holds the
 * two to the same answer.
 */
async function deliveryRecordOf(storeId: string, phone: string | null) {
  if (!phone) return null;
  const db = await dbForStore(storeId);
  const his = {
    storeId,
    customer: { is: { storeId, phoneNormalized: phone } },
    NOT: { phoneCheck: { is: { disputedAt: { not: null } } } },
  };
  const [orders, delivered, refused] = await Promise.all([
    db.storeOrder.count({ where: his }),
    db.storeOrder.count({ where: { ...his, statusEvents: { some: { toStatus: "completed" } } } }),
    db.storeOrder.count({
      where: {
        ...his,
        fulfilment: { not: "pickup" },
        statusEvents: { some: { fromStatus: "out_for_delivery", toStatus: "returned" } },
      },
    }),
  ]);
  return { orders, delivered, refused };
}

/**
 * ج-12 on the merchant's orders list: each row carries its phone's record (null without one), and,
 * ق-473, what its customer said when asked (null when it waits for no word).
 */
export async function withRecords<T extends { orders: { id: string }[] }>(id: string, list: T) {
  const ids = list.orders.map((order) => order.id);
  const [records, marks, numbers] = await Promise.all([
    deliveryRecords(id, ids),
    currentMarks(id, ids),
    numberMarks(id, ids),
  ]);
  const orders = list.orders.map((o) => ({
    ...o,
    deliveryRecord: records.get(o.id) ?? null,
    contactMark: marks.get(o.id) ?? null,
    numberMark: numbers.get(o.id) ?? null, // ق-515
  }));
  return { ...list, orders };
}

/**
 * ج-12 on the order's own page — and, ق-365, the phone's record across the whole platform when
 * the store's plan opens it (null otherwise). Beside an order the store received it spends no
 * lookup: the store did not choose the number.
 */
export async function orderWithRecord(storeId: string, orderId: string, merchantId: string) {
  const [order, { phone, buyerHasAccount }] = await Promise.all([
    orderForStore(storeId, orderId),
    buyerOf(storeId, orderId),
  ]);
  const lines = order.items ?? [];
  const [pictures, deliveryRecord, reliability, contact, numbers] = await Promise.all([
    firstPictures(storeId, lines), // ق-481
    deliveryRecordOf(storeId, phone),
    reliabilityForOrder(merchantId, phone),
    contactOf(storeId, order), // ق-473
    numberMarks(storeId, [orderId]), // ق-515
  ]);
  const items = lines.map((line) => withPicture(pictures, line));
  const numberMark = numbers.get(orderId) ?? null;
  return { ...order, items, buyerHasAccount, deliveryRecord, reliability, contact, numberMark };
}
