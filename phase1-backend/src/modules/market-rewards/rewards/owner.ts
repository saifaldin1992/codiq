/**
 * Market rewards — owner. Split verbatim from rewards.service.ts (review batch 2, ت-١٣);
 * rewards.service.ts re-exports what it always exported.
 */
import { prisma } from "../../../db/prisma.js";
import { HttpError } from "../../../auth/auth.errors.js";
import { COUPON_VIEW } from "./view.js";
import type { PlatformActor } from "../../../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "../../../services/platform-audit.service.js";
import type { Prisma } from "@prisma/client";
import { toAsciiDigits } from "../../../../../shared/text/digits.js";

/** The owner's market coupons are platform money: every change is in the platform audit log. */
function auditCoupon(
  tx: Prisma.TransactionClient,
  actor: PlatformActor,
  coupon: { id: string; code: string; title: string },
  action: "platform_coupon_created" | "platform_coupon_updated" | "platform_coupon_stores_changed",
  metadata: Prisma.InputJsonValue
) {
  return recordPlatformAuditEvent(tx, {
    entityType: "platform_coupon",
    entityId: coupon.id,
    entityLabel: `${coupon.code} — ${coupon.title}`,
    action,
    actor,
    metadata,
  });
}

// ── the owner ──────────────────────────────────────────────────────────────

type CouponInput = {
  code: string;
  title: string;
  description?: string | null;
  kind: "percent" | "fixed";
  percentOff?: number | null;
  amountOffIqd?: number | null;
  maxDiscountIqd?: number | null;
  minSubtotalIqd: number;
  startsAt: Date;
  endsAt: Date;
  totalLimit?: number | null;
  pointsCost: number;
  allStores: boolean;
  isActive: boolean;
};

function couponData(input: CouponInput) {
  return {
    code: toAsciiDigits(input.code).toUpperCase(),
    title: input.title,
    description: input.description ?? null,
    kind: input.kind,
    percentOff: input.kind === "percent" ? (input.percentOff ?? null) : null,
    amountOffIqd: input.kind === "fixed" ? (input.amountOffIqd ?? null) : null,
    maxDiscountIqd: input.maxDiscountIqd ?? null,
    minSubtotalIqd: input.minSubtotalIqd,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    totalLimit: input.totalLimit ?? null,
    pointsCost: input.pointsCost,
    allStores: input.allStores,
    isActive: input.isActive,
  };
}

export async function ownerCoupons() {
  const rows = await prisma.platformCoupon.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
    select: {
      ...COUPON_VIEW,
      stores: { select: { store: { select: { slug: true, name: true } } }, take: 500 },
    },
  });
  const used = await prisma.shopperCoupon.groupBy({
    by: ["couponId"],
    where: { usedOrderId: { not: null }, couponId: { in: rows.map((row) => row.id) } },
    _count: { _all: true },
  });
  return {
    coupons: rows.map(({ stores, ...row }) => ({
      ...row,
      stores: stores.map(({ store }) => store),
      used: used.find((entry) => entry.couponId === row.id)?._count._all ?? 0,
    })),
  };
}

/** The stores named, each with its id; a link that is no store's is refused by name. */
async function storesBySlug(storeSlugs: string[]) {
  const stores = await prisma.store.findMany({
    where: { slug: { in: storeSlugs } },
    select: { id: true, slug: true },
  });
  const missing = storeSlugs.filter((slug) => !stores.some((store) => store.slug === slug));
  if (missing.length)
    throw new HttpError(422, "STORE_NOT_FOUND", "متاجر غير موجودة.", { storeSlugs: missing });
  return stores;
}

export async function createCoupon(
  actor: PlatformActor,
  input: CouponInput & { storeSlugs: string[] }
) {
  if (
    await prisma.platformCoupon.findUnique({
      where: { code: toAsciiDigits(input.code).toUpperCase() },
      select: { id: true },
    })
  )
    throw new HttpError(409, "COUPON_CODE_TAKEN", "يوجد كوبون بهذا الرمز.");
  const stores = input.allStores ? [] : await storesBySlug(input.storeSlugs);
  return prisma.$transaction(async (tx) => {
    const coupon = await tx.platformCoupon.create({
      data: {
        ...couponData(input),
        stores: { create: stores.map((store) => ({ storeId: store.id })) },
      },
      select: COUPON_VIEW,
    });
    await auditCoupon(tx, actor, coupon, "platform_coupon_created", {
      code: coupon.code,
      pointsCost: coupon.pointsCost,
      ...(input.allStores ? {} : { stores: stores.map((store) => store.slug) }),
    });
    return { coupon };
  });
}

/**
 * Once handed out, what a coupon is worth no longer changes — only its dates, its limit upward, and
 * whether it is offered.
 */
export async function updateCoupon(actor: PlatformActor, id: string, input: CouponInput) {
  const coupon = await prisma.platformCoupon.findUnique({ where: { id } });
  if (!coupon) throw new HttpError(404, "COUPON_NOT_FOUND", "الكوبون غير موجود.");
  const data = couponData(input);
  if (coupon.issuedCount > 0) {
    const worth = [
      "code",
      "kind",
      "percentOff",
      "amountOffIqd",
      "maxDiscountIqd",
      "minSubtotalIqd",
      "pointsCost",
      "allStores",
    ] as const;
    const changed = worth.find(
      (field) =>
        (data as Record<string, unknown>)[field] !== (coupon as Record<string, unknown>)[field]
    );
    if (changed)
      throw new HttpError(
        409,
        "COUPON_ALREADY_ISSUED",
        "وُزّع هذا الكوبون؛ لا تتغيّر قيمته ولا شروطه. أنشئ كوبوناً جديداً."
      );
    if (data.totalLimit !== null && data.totalLimit < coupon.issuedCount)
      throw new HttpError(
        422,
        "COUPON_LIMIT_BELOW_ISSUED",
        `وُزّع ${coupon.issuedCount} منه بالفعل.`
      );
    await refuseTakingBackHeldCopies(coupon, data);
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.platformCoupon.update({ where: { id }, data, select: COUPON_VIEW });
    const terms = (row: { isActive: boolean; endsAt: Date; totalLimit: number | null }) => ({
      isActive: row.isActive,
      endsAt: row.endsAt.toISOString(),
      totalLimit: row.totalLimit,
    });
    await auditCoupon(tx, actor, updated, "platform_coupon_updated", {
      before: terms(coupon),
      after: terms(updated),
    });
    return { coupon: updated };
  });
}

/**
 * A copy a shopper holds (often one he paid points for) must stay usable for as long as it was
 * promised. Ending the coupon early, starting it later or switching it off would take back what
 * was given. To stop NEW copies, lower the total limit to what was issued: held ones keep working.
 */
async function refuseTakingBackHeldCopies(
  coupon: { id: string; issuedCount: number; isActive: boolean; startsAt: Date; endsAt: Date },
  data: { isActive: boolean; startsAt: Date; endsAt: Date }
) {
  const shortens =
    data.endsAt < coupon.endsAt ||
    data.startsAt > coupon.startsAt ||
    (coupon.isActive && !data.isActive);
  if (!shortens) return;
  const held = await prisma.shopperCoupon.count({
    where: { couponId: coupon.id, usedOrderId: null },
  });
  if (held > 0)
    throw new HttpError(
      409,
      "COUPON_HELD_BY_SHOPPERS",
      `في محافظ المتسوّقين ${held} نسخة غير مستعملة من هذا الكوبون، فلا يُقصَّر ولا يُوقف. لإيقاف توزيعه اجعل الحدّ الأقصى ${coupon.issuedCount}.`,
      { held }
    );
}

export async function setCouponStores(actor: PlatformActor, id: string, storeSlugs: string[]) {
  const coupon = await prisma.platformCoupon.findUnique({
    where: { id },
    select: { id: true, code: true, title: true, issuedCount: true },
  });
  if (!coupon) throw new HttpError(404, "COUPON_NOT_FOUND", "الكوبون غير موجود.");
  const stores = await storesBySlug(storeSlugs);
  // Handed out, its stores may grow but not shrink: a store removed is value taken from coupons
  // shoppers already hold, some paid for in points (review batch 2, م-١٣).
  if (coupon.issuedCount > 0) {
    const kept = new Set(stores.map((store) => store.id));
    const current = await prisma.platformCouponStore.findMany({
      where: { couponId: id },
      select: { storeId: true },
    });
    if (current.some((row) => !kept.has(row.storeId)))
      throw new HttpError(
        409,
        "COUPON_ALREADY_ISSUED",
        "وُزّع هذا الكوبون؛ يمكن إضافة متاجر إليه لا حذفها. أنشئ كوبوناً جديداً."
      );
  }
  await prisma.$transaction(async (tx) => {
    const before = await tx.platformCouponStore.findMany({
      where: { couponId: id },
      select: { store: { select: { slug: true } } },
    });
    await tx.platformCouponStore.deleteMany({ where: { couponId: id } });
    await tx.platformCouponStore.createMany({
      data: stores.map((store) => ({ couponId: id, storeId: store.id })),
    });
    await auditCoupon(tx, actor, coupon, "platform_coupon_stores_changed", {
      before: before.map((row) => row.store.slug),
      after: stores.map((store) => store.slug),
    });
  });
  return { couponId: id, storeSlugs: stores.map((store) => store.slug) };
}

/**
 * What the programme costs the platform: the platform discounts on completed orders, net of
 * returns.
 */
export async function rewardsReport() {
  const [ledger, outstanding, issued, used] = await Promise.all([
    prisma.ledgerEntry.groupBy({ by: ["entryType"], _sum: { platformDiscountIqd: true } }),
    prisma.shopperPointsEntry.aggregate({ _sum: { delta: true } }),
    prisma.shopperCoupon.count(),
    prisma.shopperCoupon.count({ where: { usedOrderId: { not: null } } }),
  ]);
  const cost = ledger.reduce(
    (sum, row) =>
      sum + (row.entryType === "order_completed" ? 1 : -1) * (row._sum.platformDiscountIqd ?? 0),
    0
  );
  return {
    platformDiscountIqd: cost,
    pointsOutstanding: Math.max(0, outstanding._sum.delta ?? 0),
    couponsIssued: issued,
    couponsUsed: used,
  };
}
