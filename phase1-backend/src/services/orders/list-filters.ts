/**
 * Ideas study ع-2 — the orders list's own filters beyond status, dates, search and tag:
 * governorate, payment method, payment status, channel (the store's own site, the market, the
 * counter), courier, product, variant, (ع-1) delivery stage and (ق-473) the customer's word. The
 * list, its CSV export and the status-tab counts all read them from here, so the three answer the
 * same question.
 *
 * The search box also finds an order by its waybill number (رقم البوليصة) — an EXACT number on
 * the order or on any of its shipments, beside the order number, name and phone search.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { CONTACT_MARKS } from "../../../../shared/orders/contact-marks.js";
import { GOVERNORATES } from "../governorates.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import { orderSearchIds } from "../order-lifecycle.service.js";

const ORDER_PAYMENT_METHODS = [
  "cod",
  "cash",
  "zaincash",
  "asiahawala",
  "fib",
  "card",
  "market_card",
  "market_instalments",
  "market_partner",
  "legacy",
] as const;
const ORDER_PAYMENT_STATUSES = [
  "unpaid",
  "awaiting_transfer",
  "awaiting_payment",
  "instalments",
  "paid",
  "partially_paid",
  "refunded",
] as const;
/** store = the store's own site, market = ordered through the market, pos = the counter. */
const ORDER_CHANNELS = ["store", "market", "pos"] as const;

/**
 * ع-1: the delivery stages (modules/market-orders/reasons.ts owns the labels; services do not
 * import modules). order-stages.integration.mjs filters by every code the module lists, so the
 * two cannot drift. A stage means something only while the parcel is being prepared or is out.
 */
const DELIVERY_STAGE_CODES = [
  "prepared",
  "at_warehouse",
  "with_courier",
  "on_the_way",
  "postponed",
  "undeliverable",
  "returning",
] as const;
const STAGED_STATUSES = ["preparation", "out_for_delivery"];

const COURIER_MAX = 120;
const TRACKING_CAP = 50;

function invalid(field: string): never {
  throw new HttpError(422, "INVALID_ORDER_FILTER", `قيمة التصفية «${field}» غير معروفة.`);
}

function text(value: unknown, field: string): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") invalid(field);
  return value.trim() || undefined;
}

function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]) {
  const picked = text(value, field);
  if (picked === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(picked)) invalid(field);
  return picked as T;
}

function uuid(value: unknown, field: string) {
  const picked = text(value, field);
  if (picked !== undefined && !UUID_PATTERN.test(picked)) invalid(field);
  return picked;
}

function channelWhere(channel: (typeof ORDER_CHANNELS)[number]): Prisma.StoreOrderWhereInput {
  if (channel === "pos") return { source: "pos" };
  if (channel === "market") return { viaMarket: true };
  return { viaMarket: false, source: { not: "pos" } };
}

/** The attribute filters. Unknown values are refused (422), never silently ignored. */
export function orderAttributeFilter(query: Record<string, unknown>): Prisma.StoreOrderWhereInput {
  const governorate = oneOf(
    query.governorate,
    "governorate",
    GOVERNORATES.map((entry) => entry.key)
  );
  const paymentMethod = oneOf(query.paymentMethod, "paymentMethod", ORDER_PAYMENT_METHODS);
  const paymentStatus = oneOf(query.paymentStatus, "paymentStatus", ORDER_PAYMENT_STATUSES);
  const channel = oneOf(query.channel, "channel", ORDER_CHANNELS);
  const courier = text(query.courier, "courier");
  if (courier && courier.length > COURIER_MAX) invalid("courier");
  const stage = oneOf(query.stage, "stage", DELIVERY_STAGE_CODES);
  const contact = oneOf(query.contact, "contact", CONTACT_MARKS);
  const productId = uuid(query.productId, "productId");
  const variantId = uuid(query.variantId, "variantId");
  const item: Prisma.OrderItemWhereInput = {
    ...(productId ? { productId } : {}),
    ...(variantId ? { variantId } : {}),
  };
  return {
    ...(governorate ? { shippingGovernorate: governorate } : {}),
    ...(paymentMethod ? { paymentMethodCode: paymentMethod } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(channel ? channelWhere(channel) : {}),
    ...(courier ? { courierName: { equals: courier, mode: "insensitive" as const } } : {}),
    ...(productId || variantId ? { items: { some: item } } : {}),
    ...(contact ? { contactMarks: { some: { isCurrent: true, mark: contact } } } : {}), // ق-473
    // `NOT … notIn` rather than `status`: the status tab and the keyset's AND keep their own keys.
    ...(stage ? { deliveryStage: stage, NOT: { status: { notIn: STAGED_STATUSES } } } : {}),
  };
}

/** Orders whose waybill is exactly `q`, on the order itself or on one of its shipments. */
async function trackingIds(storeId: string, q: string): Promise<string[]> {
  if (q.length > COURIER_MAX) return [];
  const db = await dbForStore(storeId);
  const [orders, shipments] = await Promise.all([
    db.storeOrder.findMany({
      where: { storeId, trackingNumber: q },
      select: { id: true },
      take: TRACKING_CAP,
    }),
    db.shipment.findMany({
      where: { storeId, trackingNumber: q },
      select: { orderId: true },
      take: TRACKING_CAP,
    }),
  ]);
  return orders.map((row) => row.id).concat(shipments.map((row) => row.orderId));
}

/** The search box: order number, name, phone (the search engine) — and the waybill number. */
export async function orderSearchFilter(storeId: string, q: string) {
  const [found, tracked] = await Promise.all([orderSearchIds(storeId, q), trackingIds(storeId, q)]);
  return { id: { in: Array.from(new Set(found.concat(tracked))) } };
}

/** What the list narrows by beyond status, dates and tag: the search and the finer filters. */
export async function orderListNarrowing(
  storeId: string,
  query: Record<string, unknown>,
  q: string | undefined
): Promise<Prisma.StoreOrderWhereInput> {
  return { ...orderAttributeFilter(query), ...(q ? await orderSearchFilter(storeId, q) : {}) };
}
