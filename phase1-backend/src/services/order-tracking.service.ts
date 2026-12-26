/**
 * codiq CD-1a — «أين طلبي؟» public order tracking, WITHOUT a customer login.
 *
 * The whole feature is one read behind two secrets the customer already has:
 * the order number AND the recipient phone. Everything about the design is
 * defensive:
 *
 *  - The lookup is a single equality match on (store_id, order_number,
 *    recipient_phone). A wrong phone, a wrong order number, a foreign store's
 *    order, and a phone that is not even valid E.164 all produce the SAME
 *    generic 404 with the SAME message — the endpoint is never an oracle for
 *    "does this order number exist".
 *  - The projection is a deliberate ALLOW-LIST (see ORDER_TRACKING_KEYS): order
 *    number, status, a status timeline reduced to {toStatus, createdAt}, item
 *    count, total, governorate, createdAt. No customer name, no email, no phone,
 *    no address lines, no notes, no actor, no internal ids. The cd1 integration
 *    suite asserts the EXACT key sets, so widening this projection is a
 *    deliberate, test-visible act.
 *  - Rate limiting happens in the route on the existing storefront limiter, keyed on slug +
 *    phone: 10 attempts / 10 min, and ORDER_TRACK_DAY_MISSES misses a day (ق-469: a store's
 *    numbers follow one another).
 */
import { HttpError } from "../auth/auth.errors.js";
import { toE164 } from "../auth/identity.js";
import { prisma } from "../db/prisma.js";
import { consumeStorefrontRateLimit, refundStorefrontRateLimit } from "./storefront/rate-limit.js";

/** Attempts per 10-minute window, per (store slug, phone). */
export const ORDER_TRACK_RATE_LIMIT = 10;
/** Misses per day, per (store slug, phone): a number that was found gives its attempt back. */
const ORDER_TRACK_DAY_MISSES = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Per-IP ceiling for the unauthenticated tracking form, all phones combined (wide: ق-417). */
export const ORDER_TRACK_IP_RATE_LIMIT = 300;

/** The exact, complete public projection. Exported for the cd1 assertions. */
export const ORDER_TRACKING_KEYS = [
  "orderNumber",
  "status",
  "statusTimeline",
  "itemCount",
  "totalIqd",
  "governorate",
  "pickup",
  "createdAt",
] as const;
export const ORDER_TRACKING_TIMELINE_KEYS = ["toStatus", "createdAt"] as const;

export interface OrderTrackingQuery {
  orderNumber: string;
  /** null when the supplied phone is not valid E.164 — treated as "no match". */
  phoneNormalized: string | null;
  /**
   * Stable per-phone limiter key; derived from the raw input so a malformed phone is still bounded.
   */
  rateLimitKey: string;
}

interface OrderTrackingView {
  orderNumber: string;
  status: string;
  statusTimeline: Array<{ toStatus: string; createdAt: Date }>;
  itemCount: number;
  totalIqd: number;
  governorate: string | null;
  pickup: boolean; // ق-525: he comes for it, so its words are «جاهز للاستلام»
  createdAt: Date;
}

/**
 * Phone normalization for the PUBLIC form. Deliberately does NOT reuse
 * normalizePhone(): that helper throws a 400 INVALID_PHONE, which would let a
 * caller distinguish "bad format" from "no such order". Here an unusable phone
 * simply becomes null and falls through to the same generic 404.
 *
 * P27-12: the body moved to identity.ts as toE164() so the merchant paths can
 * share it. The CONTRACT here is unchanged and must stay unchanged — returning
 * null instead of throwing is an anti-enumeration guarantee, not a style choice.
 */
const normalizeTrackingPhone = toE164;

/** «#١٠٢٤» is 1024: his keyboard's digits, the sign and the spaces a paste brings. */
export const asOrderNumber = (typed: string) =>
  typed
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\s#\u200e\u200f\u2066-\u2069]/g, "");

/**
 * Shape validation only — the two fields must be present, textual, and of sane
 * length. Anything beyond that (a phone that does not parse, an order number
 * that does not exist) is a lookup miss, never a distinct error.
 */
export function orderTrackingQuery(body: Record<string, unknown>): OrderTrackingQuery {
  const typed = typeof body.orderNumber === "string" ? body.orderNumber : "";
  const rawOrderNumber = asOrderNumber(typed);
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  if (!rawOrderNumber || rawOrderNumber.length > 120 || !rawPhone || rawPhone.length > 40) {
    throw new HttpError(400, "INVALID_TRACKING_REQUEST", "رقم الطلب ورقم الهاتف مطلوبان.");
  }
  const phoneNormalized = normalizeTrackingPhone(rawPhone);
  // An unparsable phone must NOT become the bucket key: it is attacker-chosen
  // free text, and every distinct value would leave a permanent row behind.
  return {
    orderNumber: rawOrderNumber,
    phoneNormalized,
    rateLimitKey: `order_track:${phoneNormalized ?? "unparsed"}`,
  };
}

function notFound(): never {
  // ONE message for every miss. Do not specialize this — it is the anti-enumeration guarantee.
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "الطلب غير موجود.");
}

/** What `find` answers for his phone; a miss is counted against the day, and is a plain 404. */
export async function foundWithin<T>(
  storeId: string,
  query: OrderTrackingQuery,
  find: (phone: string) => Promise<T | null>
): Promise<T> {
  if (!query.phoneNormalized) notFound();
  const today = { scope: "order_track_day", rawKey: `${storeId}:${query.rateLimitKey}` };
  await consumeStorefrontRateLimit({ ...today, limit: ORDER_TRACK_DAY_MISSES, windowMs: DAY_MS });
  const found = await find(query.phoneNormalized);
  if (found === null) notFound();
  await refundStorefrontRateLimit(today); // the day counts the misses
  return found;
}

const trackedOrder = (storeId: string, orderNumber: string, recipientPhone: string) =>
  prisma.storeOrder.findFirst({
    where: { storeId, orderNumber, recipientPhone },
    select: {
      orderNumber: true,
      status: true,
      totalIqd: true,
      shippingGovernorate: true,
      fulfilment: true,
      createdAt: true,
      items: { select: { quantity: true } },
      // Public timeline: the transition and when it happened. NEVER actorKind,
      // actorId, note, or fromStatus — those are merchant-internal.
      statusEvents: { select: { toStatus: true, createdAt: true }, orderBy: { createdAt: "asc" } },
    },
  });

export async function trackPublicOrder(
  storeId: string,
  query: OrderTrackingQuery
): Promise<OrderTrackingView> {
  const order = await foundWithin(storeId, query, (phone) =>
    trackedOrder(storeId, query.orderNumber, phone)
  );
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    statusTimeline: order.statusEvents.map((event) => ({
      toStatus: event.toStatus,
      createdAt: event.createdAt,
    })),
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    totalIqd: order.totalIqd,
    governorate: order.shippingGovernorate,
    pickup: order.fulfilment === "pickup",
    createdAt: order.createdAt,
  };
}
