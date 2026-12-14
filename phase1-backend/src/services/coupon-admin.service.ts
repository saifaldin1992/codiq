/**
 * ع-6 — the merchant's coupon management (settings.manage, §8.5; PG-2 soft delete
 * and restore), split from `coupon.service.ts`, which keeps the checkout half. The
 * list can be narrowed to one STATE — what the coupon does at checkout right now:
 *
 *   expired    its window ended (permanent: editing the end date brings it back)
 *   exhausted  live uses reached `max_uses_total` (cancelled/rejected orders do not count,
 *              exactly as the checkout counts them)
 *   paused     the merchant switched it off
 *   scheduled  its window has not opened yet
 *   active     none of the above — a shopper can use it now
 *
 * The first that applies wins, so every coupon is in exactly one state.
 */
import { Prisma, type Coupon } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import { fieldLabel } from "./field-labels.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "./list-page.js";
import type { AuditActor } from "./soft-delete/audit-log.service.js";
import { LIVE } from "./soft-delete/constants.js";
import { restore, softDelete } from "./soft-delete/soft-delete.service.js";
import {
  COUPON_KINDS,
  type CouponKind,
  NON_CONSUMING_STATUSES,
  normalizeCouponCode,
} from "./coupon.service.js";

export const COUPON_STATES = ["active", "scheduled", "paused", "exhausted", "expired"] as const;
type CouponState = (typeof COUPON_STATES)[number];

/** ت-2: every coupon read carries the group it is kept for, so the card can name it. */
const WITH_GROUP = {
  _count: { select: { redemptions: true } },
  customerGroup: { select: { id: true, name: true } },
} as const;

/**
 * ت-2: `undefined` leaves the coupon's group alone, `null` opens it to every customer, and an
 * id must be a group of THIS store — the composite key would refuse another store's anyway, but
 * the merchant should read a sentence, not a constraint name.
 */
async function couponGroupId(
  db: Awaited<ReturnType<typeof dbForStoreWrite>>,
  storeId: string,
  value: unknown
): Promise<string | null | undefined> {
  if (value === undefined || value === null) return value;
  const group =
    typeof value === "string"
      ? await db.customerGroup.findFirst({ where: { id: value, storeId }, select: { id: true } })
      : null;
  if (!group) throw new HttpError(422, "INVALID_INPUT", "مجموعة العملاء غير موجودة في هذا المتجر.");
  return group.id;
}

function couponPayload(
  coupon: Coupon & {
    _count?: { redemptions: number };
    customerGroup?: { id: string; name: string } | null;
  },
  exhausted: ReadonlySet<string>,
  now = new Date()
) {
  return {
    id: coupon.id,
    code: coupon.code,
    kind: coupon.kind as CouponKind,
    percentOff: coupon.percentOff,
    amountOffIqd: coupon.amountOffIqd,
    minSubtotalIqd: coupon.minSubtotalIqd,
    maxUsesTotal: coupon.maxUsesTotal,
    maxUsesPerCustomer: coupon.maxUsesPerCustomer,
    startsAt: coupon.startsAt,
    endsAt: coupon.endsAt,
    isActive: coupon.isActive,
    customerGroup: coupon.customerGroup ?? null,
    campaignTag: coupon.campaignTag,
    redemptionCount: coupon._count?.redemptions ?? 0,
    state: stateOf(coupon, exhausted, now),
    createdAt: coupon.createdAt,
  };
}

function stateOf(coupon: Coupon, exhausted: ReadonlySet<string>, now: Date): CouponState {
  if (coupon.endsAt && coupon.endsAt < now) return "expired";
  if (exhausted.has(coupon.id)) return "exhausted";
  if (!coupon.isActive) return "paused";
  if (coupon.startsAt && coupon.startsAt > now) return "scheduled";
  return "active";
}

/**
 * The store's live coupons whose consuming uses reached their cap. Only capped coupons are
 * looked at, and the count is the checkout's own (`assertCouponUsageWithinLimits`).
 */
async function exhaustedCouponIds(db: Prisma.TransactionClient, storeId: string) {
  const rows = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT c.id FROM coupons c
    WHERE c.store_id = ${storeId}::uuid AND c.deleted_at IS NULL AND c.max_uses_total IS NOT NULL
      AND c.max_uses_total <= (
        SELECT count(*) FROM coupon_redemptions r
        JOIN store_orders o ON o.id = r.order_id
        WHERE r.coupon_id = c.id
          AND o.status::text NOT IN (${Prisma.join([...NON_CONSUMING_STATUSES])})
      )
  `);
  return new Set(rows.map((row) => row.id));
}

/** The `where` that keeps exactly one state, mirroring `stateOf`'s precedence. */
function stateWhere(state: CouponState, exhausted: string[], now: Date): Prisma.CouponWhereInput {
  const notExpired: Prisma.CouponWhereInput = { OR: [{ endsAt: null }, { endsAt: { gte: now } }] };
  if (state === "expired") return { endsAt: { lt: now } };
  if (state === "exhausted") return { AND: [notExpired, { id: { in: exhausted } }] };
  const open: Prisma.CouponWhereInput[] = [notExpired, { id: { notIn: exhausted } }];
  if (state === "paused") return { AND: [...open, { isActive: false }] };
  if (state === "scheduled")
    return { AND: [...open, { isActive: true }, { startsAt: { gt: now } }] };
  return {
    AND: [...open, { isActive: true }, { OR: [{ startsAt: null }, { startsAt: { lte: now } }] }],
  };
}

function positiveInteger(value: unknown, field: string, max = 1_000_000_000) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max)
    throw new HttpError(422, "INVALID_INPUT", `${fieldLabel(field)}: عدد صحيح موجب.`);
  return parsed;
}

function optionalPositiveInteger(value: unknown, field: string, max?: number) {
  if (value === undefined || value === null || value === "") return null;
  return positiveInteger(value, field, max);
}

function nonNegativeInteger(value: unknown, field: string) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1_000_000_000)
    throw new HttpError(422, "INVALID_INPUT", `${fieldLabel(field)}: عدد صحيح غير سالب حتى مليار.`);
  return parsed;
}

function optionalDate(value: unknown, field: string) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string")
    throw new HttpError(422, "INVALID_INPUT", `${fieldLabel(field)}: تاريخ غير صالح.`);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf()))
    throw new HttpError(422, "INVALID_INPUT", `${fieldLabel(field)}: تاريخ غير صالح.`);
  return parsed;
}

function couponKind(value: unknown): CouponKind {
  if (typeof value !== "string" || !COUPON_KINDS.includes(value as CouponKind))
    throw new HttpError(422, "INVALID_INPUT", "نوع الكوبون: نسبة أو مبلغ ثابت أو توصيل مجاني.");
  return value as CouponKind;
}

/** Validates the kind-specific payload; returns the exclusive value columns. */
function kindValues(kind: CouponKind, body: Record<string, unknown>) {
  if (kind === "percent")
    return { percentOff: positiveInteger(body.percentOff, "percentOff", 100), amountOffIqd: null };
  if (kind === "fixed")
    return { percentOff: null, amountOffIqd: positiveInteger(body.amountOffIqd, "amountOffIqd") };
  return { percentOff: null, amountOffIqd: null };
}

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const COUPONS_KIND = "merchant.coupons";

/**
 * D-18: this returned EVERY live coupon in the store, forever. A merchant who
 * runs a code per campaign accumulates them monotonically — nothing here
 * expires a row — so the query grew without a ceiling and the screen rendered
 * all of it.
 */
export async function listCoupons(
  storeId: string,
  rawLimit?: unknown,
  rawCursor?: unknown,
  state?: CouponState
) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(COUPONS_KIND, rawCursor);
  const db = await dbForStore(storeId);
  const now = new Date();
  const exhausted = await exhaustedCouponIds(db, storeId);
  const rows = await db.coupon.findMany({
    // both narrowings may carry an `AND`, so they are combined, never spread over each other
    where: {
      storeId,
      ...LIVE,
      AND: [
        keysetWhere("createdAt", "desc", cursor),
        state ? stateWhere(state, Array.from(exhausted), now) : {},
      ],
    },
    include: WITH_GROUP,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(COUPONS_KIND, last.createdAt, last.id)
  );
  return { coupons: page.map((row) => couponPayload(row, exhausted, now)), nextCursor };
}

/**
 * PG-2: retiring a coupon to the trash bin. No guard — a redeemed coupon enters
 * the bin like any other and is stopped only at PURGE time by
 * `coupon_redemptions_coupon_store_fk`, where it keeps the «محفوظ لسجلاتك»
 * badge. The redemption ledger is never touched: `max_uses_total` keeps
 * counting redemptions of a deleted coupon, because they really happened.
 */
export async function deleteCoupon(storeId: string, couponId: string, actor: AuditActor) {
  return softDelete("coupon", storeId, couponId, actor);
}

export async function restoreCoupon(
  storeId: string,
  couponId: string,
  actor: AuditActor,
  overrides: Record<string, unknown>
) {
  return restore("coupon", storeId, couponId, actor, { code: overrides.code });
}

/** ع-6: the schema trimmed it; an empty or null tag is no campaign. */
function campaignTagOf(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" && value ? value : null;
}

export async function createCoupon(storeId: string, body: Record<string, unknown>) {
  if (typeof body.code !== "string") throw new HttpError(422, "INVALID_INPUT", "الرمز مطلوب.");
  const codeNormalized = normalizeCouponCode(body.code);
  if (!codeNormalized) throw new HttpError(422, "INVALID_INPUT", "الرمز مطلوب.");
  const kind = couponKind(body.kind);
  const startsAt = optionalDate(body.startsAt, "startsAt");
  const endsAt = optionalDate(body.endsAt, "endsAt");
  if (startsAt && endsAt && endsAt <= startsAt)
    throw new HttpError(422, "INVALID_INPUT", "تاريخ النهاية بعد تاريخ البداية.");
  // PG-2: LIVE only — a code held by a trashed coupon is free to reuse, exactly
  // as the partial unique index coupons_store_code_live_key allows.
  const db = await dbForStoreWrite(storeId);
  const existing = await db.coupon.findFirst({
    where: { storeId, codeNormalized, ...LIVE },
    select: { id: true },
  });
  if (existing)
    throw new HttpError(409, "DUPLICATE_COUPON_CODE", "يوجد كوبون بهذا الرمز في المتجر.");
  const customerGroupId = await couponGroupId(db, storeId, body.customerGroupId);
  const coupon = await db.coupon.create({
    data: {
      storeId,
      code: body.code.trim(),
      codeNormalized,
      kind,
      ...kindValues(kind, body),
      minSubtotalIqd:
        body.minSubtotalIqd === undefined
          ? 0
          : nonNegativeInteger(body.minSubtotalIqd, "minSubtotalIqd"),
      maxUsesTotal: optionalPositiveInteger(body.maxUsesTotal, "maxUsesTotal"),
      maxUsesPerCustomer: optionalPositiveInteger(body.maxUsesPerCustomer, "maxUsesPerCustomer"),
      startsAt,
      endsAt,
      isActive: body.isActive === undefined ? true : body.isActive === true,
      customerGroupId: customerGroupId ?? null,
      campaignTag: campaignTagOf(body.campaignTag) ?? null,
    },
    include: WITH_GROUP,
  });
  return couponPayload(coupon, new Set()); // a new coupon has no redemptions
}

/** A PATCH's floor and caps: only the fields it names, each checked as on create. */
function capsPatch(body: Record<string, unknown>): Prisma.CouponUncheckedUpdateInput {
  const data: Prisma.CouponUncheckedUpdateInput = {};
  if (body.minSubtotalIqd !== undefined)
    data.minSubtotalIqd = nonNegativeInteger(body.minSubtotalIqd, "minSubtotalIqd");
  for (const field of ["maxUsesTotal", "maxUsesPerCustomer"] as const)
    if (body[field] !== undefined) data[field] = optionalPositiveInteger(body[field], field);
  return data;
}

export async function updateCoupon(
  storeId: string,
  couponId: string,
  body: Record<string, unknown>
) {
  const db = await dbForStoreWrite(storeId);
  const existing = await db.coupon.findFirst({ where: { id: couponId, storeId, ...LIVE } });
  if (!existing) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الكوبون غير موجود في هذا المتجر.");
  const data: Prisma.CouponUncheckedUpdateInput = {};
  if (body.code !== undefined) {
    if (typeof body.code !== "string") throw new HttpError(422, "INVALID_INPUT", "الرمز نص.");
    const codeNormalized = normalizeCouponCode(body.code);
    // Review 3, ٤١: without this an empty code matched every coupon as «already exists».
    if (!codeNormalized) throw new HttpError(422, "INVALID_INPUT", "الرمز مطلوب.");
    if (codeNormalized !== existing.codeNormalized) {
      const duplicate = await db.coupon.findFirst({
        where: { storeId, codeNormalized, ...LIVE },
        select: { id: true },
      });
      if (duplicate)
        throw new HttpError(409, "DUPLICATE_COUPON_CODE", "يوجد كوبون بهذا الرمز في المتجر.");
    }
    data.code = body.code.trim();
    data.codeNormalized = codeNormalized;
  }
  // The kind and its payload always move together so the exclusive CHECK holds.
  if (body.kind !== undefined) {
    const kind = couponKind(body.kind);
    data.kind = kind;
    Object.assign(data, kindValues(kind, body));
  } else if (body.percentOff !== undefined || body.amountOffIqd !== undefined) {
    Object.assign(data, kindValues(existing.kind as CouponKind, body));
  }
  Object.assign(data, capsPatch(body));
  if (body.startsAt !== undefined) data.startsAt = optionalDate(body.startsAt, "startsAt");
  if (body.endsAt !== undefined) data.endsAt = optionalDate(body.endsAt, "endsAt");
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean")
      throw new HttpError(422, "INVALID_INPUT", "الحالة نعم أو لا.");
    data.isActive = body.isActive;
  }
  const customerGroupId = await couponGroupId(db, storeId, body.customerGroupId);
  if (customerGroupId !== undefined) data.customerGroupId = customerGroupId;
  if (body.campaignTag !== undefined) data.campaignTag = campaignTagOf(body.campaignTag);
  const nextStartsAt =
    body.startsAt !== undefined ? (data.startsAt as Date | null) : existing.startsAt;
  const nextEndsAt = body.endsAt !== undefined ? (data.endsAt as Date | null) : existing.endsAt;
  if (nextStartsAt && nextEndsAt && nextEndsAt <= nextStartsAt)
    throw new HttpError(422, "INVALID_INPUT", "تاريخ النهاية بعد تاريخ البداية.");
  const coupon = await db.coupon.update({
    where: { id: existing.id },
    data,
    include: WITH_GROUP,
  });
  // the cap may just have moved, so the state is read after the write
  return couponPayload(coupon, await exhaustedCouponIds(db, storeId));
}
