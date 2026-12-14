/**
 * Ideas study ج-12 — the shopper's record at THIS store's door, shown beside each order so the
 * merchant knows which cash-on-delivery order deserves a confirmation call. Keyed on the
 * per-store customer row's normalised phone (ق-201 shadow rows included), so one store never
 * sees what the phone did at another. Counts only; the phone never leaves this query.
 *
 *   orders    — every order of that phone at this store (this one included)
 *   delivered — orders that reached «completed» (a later return does not undo the hand-over)
 *   refused   — parcels turned back AT THE DOOR: out_for_delivery → returned
 *
 * Informational only: nothing is blocked on it.
 */
import { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { orderForStore } from "../order-lifecycle.service.js";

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
        )::int AS refused
      FROM customers c
      JOIN store_orders o ON o.customer_id = c.id AND o.store_id = c.store_id
      LEFT JOIN order_status_events e ON e.order_id = o.id AND e.store_id = o.store_id
      WHERE c.store_id = ${storeId}::uuid AND c.phone_normalized IN (SELECT phone FROM page)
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

/**
 * The record for one order (its detail page), or null when the order has no customer phone.
 * Three counts on the same definitions as the page query above; the integration test holds the
 * two to the same answer.
 */
async function deliveryRecordOf(storeId: string, orderId: string) {
  const db = await dbForStore(storeId);
  const order = await db.storeOrder.findFirst({
    where: { id: orderId, storeId },
    select: { customer: { select: { phoneNormalized: true } } },
  });
  const phone = order?.customer?.phoneNormalized;
  if (!phone) return null;
  const his = { storeId, customer: { is: { storeId, phoneNormalized: phone } } };
  const [orders, delivered, refused] = await Promise.all([
    db.storeOrder.count({ where: his }),
    db.storeOrder.count({ where: { ...his, statusEvents: { some: { toStatus: "completed" } } } }),
    db.storeOrder.count({
      where: {
        ...his,
        statusEvents: { some: { fromStatus: "out_for_delivery", toStatus: "returned" } },
      },
    }),
  ]);
  return { orders, delivered, refused };
}

/** ج-12 on the merchant's orders list: each row carries its phone's record (null without one). */
export async function withRecords<T extends { orders: { id: string }[] }>(id: string, list: T) {
  const records = await deliveryRecords(id, list.orders.map((order) => order.id));
  const orders = list.orders.map((o) => ({ ...o, deliveryRecord: records.get(o.id) ?? null }));
  return { ...list, orders };
}

/** ج-12 on the order's own page. */
export async function orderWithRecord(storeId: string, orderId: string) {
  const order = await orderForStore(storeId, orderId);
  return { ...order, deliveryRecord: await deliveryRecordOf(storeId, orderId) };
}
