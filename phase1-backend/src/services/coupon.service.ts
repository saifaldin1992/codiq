/**
 * codiq phase 20B-1 — coupons engine (D-08). Merchant management
 * (settings.manage, §8.5) + checkout helpers. The ONLY authority on whether a
 * coupon applies is the checkout transaction: `lockCouponForCheckout` locks the
 * coupon FOR UPDATE, and the caller MUST invoke it BEFORE the ordered variant
 * locks (coupon -> variants: no deadlock, a deterministic usage count). The
 * public preview endpoint is advisory only.
 *
 * PG-2: a coupon is SOFT-deleted (`deleted_at`, restorable for 30 days);
 * redemptions and orders reference it forever, and the purge is refused by the
 * foreign-key wall for any coupon ever redeemed. Every read carries `LIVE`.
 *
 * ع-6: the merchant's management half moved to `coupon-admin.service.ts`; this
 * file keeps the checkout half.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { LIVE } from "./soft-delete/constants.js";
import { toAsciiDigits } from "../../../shared/text/digits.js";

export const COUPON_KINDS = ["percent", "fixed", "free_shipping"] as const;
export type CouponKind = (typeof COUPON_KINDS)[number];

// Runtime-constructed: the root tsconfig's ES5 target rejects a `u` flag literal.
const CODE_PATTERN = new RegExp("^[\\p{L}\\p{N}_-]{2,40}$", "u");

/** Uppercased trimmed form — the identity used by UNIQUE(store_id, code_normalized). */
export function normalizeCouponCode(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new HttpError(400, "INVALID_COUPON_CODE", "رمز الكوبون نص.");
  const normalized = toAsciiDigits(value.trim()).toUpperCase();
  if (!CODE_PATTERN.test(normalized))
    throw new HttpError(
      400,
      "INVALID_COUPON_CODE",
      "رمز الكوبون من 2 إلى 40 حرفاً إنجليزياً أو رقماً أو - أو _."
    );
  return normalized;
}

/** Orders that never shipped: their redemptions do not consume a coupon's uses. */
export const NON_CONSUMING_STATUSES = ["cancelled", "rejected"] as const;

type CouponRow = {
  id: string;
  kind: CouponKind;
  code: string;
  percentOff: number | null;
  amountOffIqd: number | null;
  minSubtotalIqd: number;
  maxUsesTotal: number | null;
  maxUsesPerCustomer: number | null;
};

function assertCouponWindowAndActive(
  coupon: { isActive: boolean; startsAt: Date | null; endsAt: Date | null },
  now: Date
) {
  if (!coupon.isActive)
    throw new HttpError(422, "COUPON_INVALID", "هذا الكوبون غير صالح في هذا المتجر.");
  if ((coupon.startsAt && coupon.startsAt > now) || (coupon.endsAt && coupon.endsAt < now)) {
    throw new HttpError(422, "COUPON_EXPIRED", "هذا الكوبون خارج مدة صلاحيته.");
  }
}

/**
 * Ideas study ت-2: a coupon kept for one customer group applies to that group's members only.
 * Nobody signed in is nobody in the group, so an anonymous preview is refused the same way —
 * the shopper learns the coupon is not for them before checkout, not at it.
 */
async function assertCouponForCustomer(
  tx: Prisma.TransactionClient | typeof prisma,
  coupon: { storeId: string; customerGroupId: string | null },
  customerId: string | undefined
) {
  if (!coupon.customerGroupId) return;
  const member = customerId
    ? await tx.customerGroupMember.count({
        where: { storeId: coupon.storeId, groupId: coupon.customerGroupId, customerId },
      })
    : 0;
  if (!member)
    throw new HttpError(422, "COUPON_NOT_FOR_YOU", "هذا الكوبون مخصّص لمجموعة زبائن لست منها.");
}

async function assertCouponUsageWithinLimits(
  tx: Prisma.TransactionClient | typeof prisma,
  coupon: Pick<CouponRow, "id" | "maxUsesTotal" | "maxUsesPerCustomer"> & { storeId: string },
  customerId: string | undefined,
  recipientPhone?: string | null
) {
  // Owner policy: cancelled/rejected orders never shipped, so their redemptions
  // do not consume uses (rows stay append-only; counting is status-filtered).
  // Returned orders DID ship — those keep consuming.
  const consumingOrder: Prisma.StoreOrderWhereInput = {
    status: { notIn: [...NON_CONSUMING_STATUSES] },
  };
  if (coupon.maxUsesTotal !== null) {
    const total = await tx.couponRedemption.count({
      where: { couponId: coupon.id, order: consumingOrder },
    });
    if (total >= coupon.maxUsesTotal)
      throw new HttpError(422, "COUPON_EXHAUSTED", "نفدت مرات استعمال هذا الكوبون.");
  }
  if (coupon.maxUsesPerCustomer !== null && customerId) {
    // Per PERSON: a guest mints a row per typed number, so also count orders delivered
    // to the phone the courier calls — the one number a COD order cannot fake.
    const who = recipientPhone
      ? { OR: [{ customerId }, { order: { recipientPhone } }] }
      : { customerId };
    const used = await tx.couponRedemption.count({
      where: { storeId: coupon.storeId, couponId: coupon.id, order: consumingOrder, ...who },
    });
    if (used >= coupon.maxUsesPerCustomer)
      throw new HttpError(
        422,
        "COUPON_CUSTOMER_LIMIT_REACHED",
        "استعملت هذا الكوبون الحد الأقصى من المرات."
      );
  }
}

/**
 * Checkout step 1 (INSIDE the serializable transaction, BEFORE the ordered
 * variant locks): lock the coupon row FOR UPDATE, then validate activity,
 * window, and usage limits under that lock. Two competing checkouts serialize
 * on this row, so the last-use race resolves to exactly one redemption.
 *
 * ⚠ PG-2 — THE MOST DANGEROUS LINE IN THIS FILE is the `AND deleted_at IS NULL`
 * in the query below, and it must NEVER be removed. Once
 * `coupons_store_code_live_key` became a PARTIAL unique index, a store may hold
 * a live SUMMER and one or more trashed SUMMERs at the same time. Without that
 * predicate this query returns several rows, `rows[0]` picks one at random with
 * no ORDER BY, and a perfectly valid coupon is refused with 422 on the payment
 * path — intermittently, which is the worst way to fail.
 */
export async function lockCouponForCheckout(
  tx: Prisma.TransactionClient,
  storeId: string,
  customerId: string,
  codeNormalized: string,
  delivery?: { phoneContactNormalized: string | null }
): Promise<CouponRow> {
  const rows = await tx.$queryRaw<
    Array<{
      id: string;
      code: string;
      kind: string;
      percent_off: number | null;
      amount_off_iqd: number | null;
      min_subtotal_iqd: number;
      max_uses_total: number | null;
      max_uses_per_customer: number | null;
      starts_at: Date | null;
      ends_at: Date | null;
      is_active: boolean;
      customer_group_id: string | null;
    }>
  >(Prisma.sql`
    SELECT id, code, kind, percent_off, amount_off_iqd, min_subtotal_iqd, max_uses_total, max_uses_per_customer, starts_at, ends_at, is_active,
      customer_group_id
    FROM coupons
    WHERE store_id = ${storeId}::uuid AND code_normalized = ${codeNormalized} AND deleted_at IS NULL
    FOR UPDATE
  `);
  const row = rows[0];
  if (!row) throw new HttpError(422, "COUPON_INVALID", "هذا الكوبون غير صالح في هذا المتجر.");
  assertCouponWindowAndActive(
    { isActive: row.is_active, startsAt: row.starts_at, endsAt: row.ends_at },
    new Date()
  );
  await assertCouponForCustomer(
    tx,
    { storeId, customerGroupId: row.customer_group_id },
    customerId
  );
  const coupon: CouponRow = {
    id: row.id,
    kind: row.kind as CouponKind,
    code: row.code,
    percentOff: row.percent_off,
    amountOffIqd: row.amount_off_iqd,
    minSubtotalIqd: row.min_subtotal_iqd,
    maxUsesTotal: row.max_uses_total,
    maxUsesPerCustomer: row.max_uses_per_customer,
  };
  await assertCouponUsageWithinLimits(
    tx,
    {
      id: coupon.id,
      storeId,
      maxUsesTotal: coupon.maxUsesTotal,
      maxUsesPerCustomer: coupon.maxUsesPerCustomer,
    },
    customerId,
    delivery?.phoneContactNormalized
  );
  return coupon;
}

/**
 * Checkout step 2 (once the cart subtotal is known): the approved discount math
 * — floor(subtotal*p/100) | min(amount, subtotal) | 0 — and the free-shipping
 * flag. free_shipping zeroes the delivery fee ONLY and never touches
 * discount_iqd (decision §8.3).
 */
export function computeCouponDiscount(
  coupon: CouponRow,
  subtotalIqd: number
): { discountIqd: number; freeShipping: boolean } {
  if (subtotalIqd < coupon.minSubtotalIqd)
    throw new HttpError(
      422,
      "COUPON_MIN_SUBTOTAL_NOT_MET",
      "قيمة السلة أقل من الحد الأدنى لهذا الكوبون."
    );
  if (coupon.kind === "percent")
    return {
      discountIqd: Math.floor((subtotalIqd * (coupon.percentOff ?? 0)) / 100),
      freeShipping: false,
    };
  if (coupon.kind === "fixed")
    return { discountIqd: Math.min(coupon.amountOffIqd ?? 0, subtotalIqd), freeShipping: false };
  return { discountIqd: 0, freeShipping: true };
}

/**
 * Advisory public preview (rate-limited by the route). Plain reads, no lock —
 * a positive preview can still lose the in-transaction re-validation, which
 * remains the sole authority.
 */
export async function previewCoupon(
  storeId: string,
  customerId: string | undefined,
  rawCode: unknown,
  subtotalIqd: number
) {
  const codeNormalized = normalizeCouponCode(rawCode);
  if (!codeNormalized) throw new HttpError(400, "INVALID_COUPON_CODE", "رمز الكوبون مطلوب.");
  // PG-2: findUnique({ storeId_codeNormalized }) no longer exists — the full
  // unique constraint became the partial index coupons_store_code_live_key, and
  // the compiler forced this into a LIVE-filtered findFirst.
  const coupon = await prisma.coupon.findFirst({ where: { storeId, codeNormalized, ...LIVE } });
  if (!coupon) throw new HttpError(422, "COUPON_INVALID", "هذا الكوبون غير صالح في هذا المتجر.");
  assertCouponWindowAndActive(coupon, new Date());
  await assertCouponForCustomer(prisma, coupon, customerId);
  await assertCouponUsageWithinLimits(prisma, coupon, customerId);
  const { discountIqd, freeShipping } = computeCouponDiscount(
    {
      id: coupon.id,
      kind: coupon.kind as CouponKind,
      code: coupon.code,
      percentOff: coupon.percentOff,
      amountOffIqd: coupon.amountOffIqd,
      minSubtotalIqd: coupon.minSubtotalIqd,
      maxUsesTotal: coupon.maxUsesTotal,
      maxUsesPerCustomer: coupon.maxUsesPerCustomer,
    },
    subtotalIqd
  );
  return { code: coupon.code, kind: coupon.kind as CouponKind, discountIqd, freeShipping };
}
