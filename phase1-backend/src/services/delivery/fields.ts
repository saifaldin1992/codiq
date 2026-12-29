/**
 * Delivery and cash on delivery — fields. Split verbatim from delivery.service.ts
 * (review batch 4, ت-٥); delivery.service.ts re-exports what it always exported.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { fieldLabel } from "../field-labels.js";

const COURIER_NAME_MAX_LENGTH = 120;

const TRACKING_NUMBER_MAX_LENGTH = 120;

/** A reconciliation or manifest window may span at most this many days — a report, not a list. */
const DELIVERY_WINDOW_MAX_DAYS = 62;

/** Suggested courier names come from the store's own recent handovers. */
export const COURIER_SUGGESTION_DAYS = 90;

export const MANIFEST_PAGE_SIZE = 200;

export const COD_COLLECT_BATCH_LIMIT = 200;

/** Optional text, trimmed; empty means «clear it». */
function optionalDeliveryText(
  value: unknown,
  field: string,
  max: number
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string")
    throw new HttpError(422, "INVALID_DELIVERY_FIELD", `${fieldLabel(field)}: نص.`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max)
    throw new HttpError(422, "INVALID_DELIVERY_FIELD", `${fieldLabel(field)}: حتى ${max} حرف.`);
  return trimmed;
}

/**
 * The delivery fields a transition or a correction may carry. Parsed once,
 * here, so the transition and the PATCH refuse the same things the same way.
 */
export function parseDeliveryFields(body: Record<string, unknown>): {
  courierName?: string | null;
  trackingNumber?: string | null;
} {
  return {
    courierName: optionalDeliveryText(body.courierName, "courierName", COURIER_NAME_MAX_LENGTH),
    trackingNumber: optionalDeliveryText(
      body.trackingNumber,
      "trackingNumber",
      TRACKING_NUMBER_MAX_LENGTH
    ),
  };
}

/** The column subset every reader of the handover facts uses. */
export const deliverySelect = {
  courierName: true,
  trackingNumber: true,
  handedOverAt: true,
  codCollectedAt: true,
  codRefundedAt: true,
} as const;

export function windowFrom(query: Record<string, unknown>): {
  from: Date;
  to: Date;
  courier: string | null;
} {
  const parse = (value: unknown, field: string): Date | null => {
    if (value === undefined || value === "") return null;
    if (typeof value !== "string")
      throw new HttpError(422, "INVALID_DELIVERY_WINDOW", `${fieldLabel(field)}: تاريخ غير صالح.`);
    const parsed = new Date(value);
    if (Number.isNaN(parsed.valueOf()))
      throw new HttpError(422, "INVALID_DELIVERY_WINDOW", `${fieldLabel(field)}: تاريخ غير صالح.`);
    return parsed;
  };
  const now = new Date();
  const to = parse(query.to, "to") ?? now;
  // Default: the day that just happened — the manifest a courier collects in
  // the morning is yesterday evening's parcels plus today's.
  const from = parse(query.from, "from") ?? new Date(to.getTime() - 86_400_000);
  if (from > to)
    throw new HttpError(422, "INVALID_DELIVERY_WINDOW", "تاريخ البداية قبل تاريخ النهاية.");
  if (to.getTime() - from.getTime() > DELIVERY_WINDOW_MAX_DAYS * 86_400_000) {
    throw new HttpError(
      422,
      "INVALID_DELIVERY_WINDOW",
      `الفترة حتى ${DELIVERY_WINDOW_MAX_DAYS} يوماً.`
    );
  }
  const courier = optionalDeliveryText(query.courier, "courier", COURIER_NAME_MAX_LENGTH) ?? null;
  return { from, to, courier };
}

/**
 * ق-408 — whose hands the money of an order goes through. Codiq holds only what a card, a
 * lender or the partner app paid; everything else — the cash at the door, a transfer to the
 * merchant's own account, what he took beforehand — reaches him and never passes through it. An
 * instalment plan covers the goods and leaves the delivery fee to be paid in cash (M13a).
 */
interface OrderMoney {
  paymentMethodCode: string;
  totalIqd: number;
  deliveryFeeIqd: number;
}
const PAID_ONLINE = ["card", "market_card", "market_partner"];
const PAID_BY_LENDER = "market_instalments";
function heldByPlatformIqd(order: OrderMoney): number {
  if (PAID_ONLINE.includes(order.paymentMethodCode)) return order.totalIqd;
  if (order.paymentMethodCode === PAID_BY_LENDER) return order.totalIqd - order.deliveryFeeIqd;
  return 0;
}

/** What the merchant ends up with directly once the order is delivered. */
export function merchantTakesIqd(order: OrderMoney): number {
  return order.totalIqd - heldByPlatformIqd(order);
}

/**
 * The cash the door brings: his part of the order, less what he was already paid for it
 * (ج-1 (3)). The courier's screen and the ledger both read this, before and after delivery.
 */
export function cashAtDoorIqd(order: OrderMoney & { receivedIqd: number }): number {
  return merchantTakesIqd(order) - order.receivedIqd;
}

/** The orders `cashAtDoorIqd` is above zero for, asked of the database. */
export function cashAtDoorWhere(columns: { totalIqd: Prisma.FieldRef<"StoreOrder", "Int"> }) {
  return [
    {
      paymentMethodCode: { notIn: [...PAID_ONLINE, PAID_BY_LENDER] },
      receivedIqd: { lt: columns.totalIqd },
    },
    { paymentMethodCode: PAID_BY_LENDER, deliveryFeeIqd: { gt: 0 } },
  ] satisfies Prisma.StoreOrderWhereInput[];
}

/** The cash STILL to be collected — nothing once the order is paid (review batch 4, م-٢). */
export function cashToCollectIqd(
  order: OrderMoney & { receivedIqd: number; paymentStatus: string }
): number {
  if (order.paymentStatus === "paid" || order.paymentStatus === "refunded") return 0;
  return cashAtDoorIqd(order);
}

/** What the door settles: what a gateway or a lender paid keeps its own word. */
const SETTLED_AT_THE_DOOR = ["unpaid", "partially_paid", "awaiting_transfer"];

const WITHOUT_CODE = "اكتمل بلا رمز استلام";

/**
 * ق-418: a market order's buyer holds a receipt code. Completing the order without it is allowed,
 * and the order's log says so.
 */
export async function arrivalNote(
  tx: Prisma.TransactionClient,
  order: { id: string; storeId: string },
  toStatus: string,
  note: string | null
) {
  if (toStatus !== "completed") return note;
  const unused = await tx.orderHandoverCode.count({
    where: { orderId: order.id, storeId: order.storeId, usedAt: null },
  });
  if (!unused) return note;
  return [WITHOUT_CODE, note].filter(Boolean).join(" — ").slice(0, 1000);
}

/**
 * What a step on the order's way writes beside its status. On the handover edge a named courier is
 * the handover itself (ق-246); a delivered order is a paid order (ق-408).
 */
export function doorChanges(
  toStatus: string,
  paymentStatus: string,
  delivery: ReturnType<typeof parseDeliveryFields>
) {
  if (toStatus === "completed" && SETTLED_AT_THE_DOOR.includes(paymentStatus))
    return { paymentStatus: "paid" };
  if (toStatus !== "out_for_delivery") return {};
  return {
    ...(delivery.courierName
      ? { courierName: delivery.courierName, handedOverAt: new Date() }
      : {}),
    ...(delivery.trackingNumber ? { trackingNumber: delivery.trackingNumber } : {}),
  };
}
