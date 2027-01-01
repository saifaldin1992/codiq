/**
 * Plans and entitlements — usage. Split verbatim from
 * entitlement.service.ts (review batch 4, ت-٢);
 * entitlement.service.ts re-exports what it always exported.
 */
import { prisma } from "../../db/prisma.js";
import { LIVE } from "../soft-delete/constants.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  type DbClient,
  type PlanFeatureCode,
  QUOTA_EXEMPT_SOURCES,
  QUOTA_EXEMPT_STATUSES,
  activePlanForMerchant,
  FEATURE_LABELS,
} from "./plans.js";
import { effectiveLimit } from "./platform-cap.js";
import { planTitle } from "../../../../shared/plans/plan-name.js";
import { BAGHDAD_OFFSET_MS } from "../store-traffic.service.js";
import { countedFrom } from "./counted-from.js";

export function monthStartBaghdad(now = new Date()): Date {
  // Review 3, ٤٧: Baghdad's month, as on every merchant screen — a UTC month began at 03:00
  // on the 1st, so a store at its limit stayed shut three hours into the new month.
  const local = new Date(now.valueOf() + BAGHDAD_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - BAGHDAD_OFFSET_MS);
}

/**
 * This month's platform-carried orders across the merchant's stores — the monthly-order quota.
 * After a move to a smaller plan the month begins on that day (ق-559).
 *
 * ق-135: a COUNTER sale does not spend it (a POS sale never passes through the platform's money
 * path). ق-243: neither does an order that carried no money (`cancelled`, `rejected`); a
 * `returned` order stays counted — it was a real delivery the platform carried.
 *
 * Phase 23 — counted store by store on store_orders(store_id, created_at), never by a join on
 * stores. Checkout runs this inside SERIALIZABLE, and PostgreSQL remembers what a transaction
 * read: the join read every store's orders, so any order placed anywhere on the platform aborted
 * every checkout in flight (40 shoppers in 40 shops: ~8–20 told «مزدحمة»). By store id it reads
 * only this merchant's orders, and only his own checkouts can collide — the ones the quota is
 * about.
 */
export async function monthlyOrderCount(
  client: DbClient,
  merchantId: string,
  now = new Date()
): Promise<number> {
  const stores = await client.store.findMany({ where: { merchantId }, select: { id: true } });
  if (stores.length === 0) return 0;
  return client.storeOrder.count({
    where: {
      storeId: { in: stores.map((store) => store.id) },
      createdAt: { gte: await countedFrom(client, merchantId, now) },
      source: { notIn: [...QUOTA_EXEMPT_SOURCES] },
      status: { notIn: [...QUOTA_EXEMPT_STATUSES] },
    },
  });
}

/**
 * ق-560: this month's sales at the till, across the merchant's stores: `before` a moment, or up to
 * now. By the day the sale was made, as his takings are, so one that reached us late is counted in
 * its own month. A sale that came back was a sale.
 */
export async function monthlySalesCount(
  client: DbClient,
  merchantId: string,
  now = new Date(),
  before?: Date
): Promise<number> {
  const stores = await client.store.findMany({ where: { merchantId }, select: { id: true } });
  if (stores.length === 0) return 0;
  const from = await countedFrom(client, merchantId, now);
  return client.storeOrder.count({
    where: {
      storeId: { in: stores.map((store) => store.id) },
      source: "pos",
      soldAt: { gte: from, ...(before && { lt: before }) },
    },
  });
}

export async function merchantUsage(
  client: DbClient,
  merchantId: string
): Promise<Record<PlanFeatureCode, number>> {
  const [
    stores,
    products,
    categories,
    staff,
    monthlyOrders,
    monthlySales,
    storage,
    prescriptionStorage,
    bannerStorage,
    logoStorage,
    categoryStorage,
    reelStorage,
  ] = await Promise.all([
    // ق-559: what the plan has put away takes no place in it.
    client.store.count({ where: { merchantId, planHiddenAt: null } }),
    // PG-2: a product in the trash bin does NOT spend the plan quota — otherwise a
    // merchant at his limit could not replace a product for thirty days. Staff is
    // already isActive-filtered, and the image aggregate below deliberately stays
    // unfiltered: those bytes really are still stored until the purge (plan §6.6).
    client.product.count({ where: { store: { merchantId }, planHiddenAt: null, ...LIVE } }),
    client.productCategory.count({
      where: { store: { merchantId }, planHiddenAt: null, ...LIVE }, // ق-558
    }),
    // Phase 32: a manager or accountant on the merchant's own team takes a seat too.
    Promise.all([
      client.storeStaffMembership.count({
        where: { isActive: true, store: { merchantId }, deletedAt: null },
      }),
      client.merchantMembership.count({ where: { merchantId, isActive: true, deletedAt: null } }),
    ]).then(([inStores, onMerchantTeam]) => inStores + onMerchantTeam),
    // ق-135: a COUNTER sale does not spend the monthly-order quota. The cap is
    // B-08's upgrade trigger for platform-carried volume; a POS sale never
    // passes through the platform's money path — counting it would let a busy
    // till silently block the merchant's own online shoppers at checkout.
    //
    // ق-243: NEITHER DOES AN ORDER THAT CARRIED NO MONEY. `cancelled` and
    // `rejected` are the two terminal states a row reaches WITHOUT a delivery —
    // the shopper changed his mind, or the merchant refused a fake COD order.
    // They used to spend the quota exactly like a sale, which turned the
    // merchant's own act of rejecting junk into the thing that closed his shop:
    // one phone with a script, inside the deliberately loose 40-per-address
    // checkout wall, filled a free shop's whole month in under an hour, and
    // every honest shopper after that read «المتجر لا يستقبل طلبات جديدة
    // حالياً» until the 1st. The merchant's bar said 200/200 and never that
    // sixty of those were the ones he refused.
    //
    // `returned` STAYS COUNTED, on purpose: a returned order was a real
    // delivery that passed through the platform's money path and was booked —
    // ق-135's definition of what the quota measures. The line is «did the
    // platform carry it», not «did the merchant keep the money».
    monthlyOrderCount(client, merchantId),
    monthlySalesCount(client, merchantId),
    client.productImage.aggregate({ where: { store: { merchantId } }, _sum: { byteSize: true } }),
    // 19-د, ق-466: prescriptions ride the same bucket and the same 5 MB ceiling as product
    // images, so they are counted here — the merchant's own next upload meets the limit, never
    // the shopper whose order waits for the prescription.
    client.orderPrescription.aggregate({
      where: { store: { merchantId } },
      _sum: { byteSize: true },
    }),
    // ق-198/ق-199: the storefront's own images — the front-page slides and the
    // logo — ride the same bucket and are charged at upload time against THIS
    // meter. Until they were summed here the charge was against a number that
    // never moved: a merchant could fill his plan with slides and the meter
    // would still read the product images alone.
    client.storeBanner.aggregate({ where: { store: { merchantId } }, _sum: { byteSize: true } }),
    // The cover too: its upload checks this limit, so what it stores must count (batch 4, ت-١).
    client.store.aggregate({
      where: { merchantId },
      _sum: { logoByteSize: true, coverByteSize: true, appIconByteSize: true },
    }),
    // ق-535: the categories' pictures.
    client.productCategory.aggregate({
      where: { store: { merchantId } },
      _sum: { imageByteSize: true },
    }),
    // Marketplace M10: the store's reels (up to 30 MB each) sit in the same bucket. Pending,
    // approved and rejected ones are all still stored; only a removed reel's video is deleted.
    client.marketReel.aggregate({
      where: { store: { merchantId }, status: { not: "removed" } },
      _sum: { videoByteSize: true },
    }),
  ]);
  return {
    max_stores: stores,
    max_products: products,
    max_categories: categories,
    max_staff: staff,
    max_monthly_orders: monthlyOrders,
    max_monthly_sales: monthlySales,
    max_image_storage_mb: Math.ceil(
      ((storage._sum.byteSize ?? 0) +
        (prescriptionStorage._sum.byteSize ?? 0) +
        (bannerStorage._sum.byteSize ?? 0) +
        (logoStorage._sum.logoByteSize ?? 0) +
        (logoStorage._sum.coverByteSize ?? 0) +
        (logoStorage._sum.appIconByteSize ?? 0) +
        (categoryStorage._sum.imageByteSize ?? 0) +
        (reelStorage._sum.videoByteSize ?? 0)) /
        (1024 * 1024)
    ),
  };
}

/**
 * Rejects the write when current usage + increment would exceed the plan limit.
 * Runs inside the caller's transaction when one is provided so the check and the
 * write see the same snapshot.
 */
export async function assertWithinPlanLimit(
  client: DbClient,
  merchantId: string,
  feature: PlanFeatureCode,
  increment = 1,
  action = "لمتابعة الإضافة"
): Promise<void> {
  // Batch 4, ت-٤: inside a transaction, queue behind any other check for this merchant until it
  // commits — otherwise five creates read the same usage and all five pass a one-slot limit.
  // Not the monthly orders: checkout runs SERIALIZABLE, which already aborts the second of two
  // orders that read the same count, and ق-222 keeps that check free of locks on purpose.
  if (!("$transaction" in client) && feature !== "max_monthly_orders") {
    await client.$queryRaw`SELECT id FROM merchants WHERE id = ${merchantId}::uuid FOR UPDATE`;
  }
  const plan = await activePlanForMerchant(client, merchantId);
  const limit = await effectiveLimit(client, plan, feature);
  // Only the meter asked about: the monthly orders alone inside a checkout (see monthlyOrderCount).
  const used =
    feature === "max_monthly_orders"
      ? await monthlyOrderCount(client, merchantId)
      : (await merchantUsage(client, merchantId))[feature];
  if (used + increment > limit) {
    throw new HttpError(
      403,
      "PLAN_LIMIT_EXCEEDED",
      `وصلت إلى حد «${FEATURE_LABELS[feature]}» في ${planTitle(plan.name)} (${limit}). قم بالترقية ${action}.`
    );
  }
}

/**
 * Charges an image upload that may REPLACE one already stored (a logo, a cover): only the new
 * picture less the old one counts, since the old one is deleted on success. Counting the whole
 * new file left a merchant at their limit unable to swap a logo for one the same size.
 */
export async function assertImageReplacementAllowed(
  merchantId: string,
  newBytes: number,
  replacedBytes: number | null,
  action: string
): Promise<void> {
  const mb = 1024 * 1024;
  const added = replacedBytes
    ? Math.max(0, Math.ceil((newBytes - replacedBytes) / mb))
    : Math.max(1, Math.ceil(newBytes / mb));
  if (added > 0)
    await assertWithinPlanLimit(prisma, merchantId, "max_image_storage_mb", added, action);
}
