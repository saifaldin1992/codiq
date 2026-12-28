/**
 * Plans and entitlements — plans. Split verbatim from
 * entitlement.service.ts (review batch 4, ت-٢);
 * entitlement.service.ts re-exports what it always exported.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import { DEFAULT_PLAN_CODE } from "./subscribe.js";
import { stoppingDays, type StoppingDays } from "./stopping-days.js";
import { subscriptionTerms, type PlanTerms } from "./terms.js";

export type DbClient = Prisma.TransactionClient | typeof prisma;

export const PLAN_FEATURE_CODES = [
  "max_stores",
  "max_products",
  "max_categories",
  "max_staff",
  "max_monthly_orders",
  "max_monthly_sales",
  "max_image_storage_mb",
] as const;

/**
 * ق-516: the month's message codes. A term of the plan like the counts above, but nothing stops at
 * it: the store goes on selling, and what is left is read in services/message-credit.
 */
export const MONTHLY_CODES = "max_monthly_codes";
/** What each plan began with, for the terms published before they named it. */
const CODES_AT_FIRST: Record<string, number> = { free: 20, starter: 200, growth: 400, pro: 800 };
export const codesIn = (terms: Record<string, number>, planCode: string) =>
  terms[MONTHLY_CODES] ?? CODES_AT_FIRST[planCode] ?? 0;

export type PlanFeatureCode = (typeof PLAN_FEATURE_CODES)[number];

/** Counted since ق-558 and ق-560: terms published before say nothing of them, and count none. */
const COUNTED_LATER: readonly PlanFeatureCode[] = ["max_categories", "max_monthly_sales"];

/** The counted limits of stored terms. */
export function limitsFrom(stored: Record<string, number>): Record<PlanFeatureCode, number> {
  const said = (code: PlanFeatureCode) => {
    if (Number.isInteger(stored[code])) return stored[code];
    return COUNTED_LATER.includes(code) ? UNLIMITED : 0;
  };
  return Object.fromEntries(PLAN_FEATURE_CODES.map((code) => [code, said(code)])) as Record<
    PlanFeatureCode,
    number
  >;
}

/**
 * Ideas study ل-13 — what a plan OPENS rather than counts: stored beside the limits (plan_features
 * and each version's `limits`) as 1 or 0. A plan locks a feature only by saying 0; terms that do
 * not mention it leave it open — so a merchant pinned to a version published before the switches
 * existed keeps everything he subscribed with until he renews.
 */
import {
  CUT_FROM,
  OPT_IN_SWITCHES,
  PLAN_SWITCH_CODES,
  type PlanSwitchCode,
} from "../../../../shared/plans/switches.js";
import { UNLIMITED } from "../../../../shared/plans/limits.js";
export { PLAN_SWITCH_CODES, type PlanSwitchCode };

export const SWITCH_LABELS: Record<PlanSwitchCode, string> = {
  custom_domain: "دومين خاصّ",
  custom_roles: "أدوار مخصّصة للفريق",
  bundles: "الحزم",
  social_pixels: "بكسل ميتا وتيك توك",
  integrations: "بكسل سناب وكوكل",
  api_keys: "مفاتيح الربط",
  webhooks: "روابط الإشعار",
  customer_reliability: "موثوقيّة الزبون",
  themes: "خط المتجر",
  abandoned_cart: "تذكير السلة المتروكة",
  card_payment: "الدفع بالبطاقة",
  auto_whatsapp: "رسائل واتساب التلقائية",
  smart_assistant: "المساعد الذكي",
};

/** Open unless the terms say 0 — or, for an opt-in switch (ق-365), shut unless they say 1. */
export function switchesFrom(stored: Record<string, unknown>): Record<PlanSwitchCode, boolean> {
  const open = (code: PlanSwitchCode) => {
    const said = stored[code] ?? stored[CUT_FROM[code] ?? code];
    return OPT_IN_SWITCHES.includes(code) ? said === 1 : said !== 0;
  };
  return Object.fromEntries(PLAN_SWITCH_CODES.map((code) => [code, open(code)])) as Record<
    PlanSwitchCode,
    boolean
  >;
}

function openUntilTheirDay(
  switches: Record<PlanSwitchCode, boolean>,
  stopping: StoppingDays,
  now: Date
) {
  const open = PLAN_SWITCH_CODES.map((code) => [
    code,
    switches[code] || (stopping[code] ?? now) > now,
  ]);
  return Object.fromEntries(open) as Record<PlanSwitchCode, boolean>;
}

export const FEATURE_LABELS: Record<PlanFeatureCode, string> = {
  max_stores: "عدد المتاجر",
  max_products: "عدد المنتجات",
  max_categories: "عدد التصنيفات",
  max_staff: "عدد الموظفين",
  max_monthly_orders: "طلبات الشهر",
  max_monthly_sales: "بيعات الكاشير في الشهر",
  max_image_storage_mb: "مساحة الصور (ميغابايت)",
};

/**
 * ق-243 — the two terminal states an order reaches WITHOUT a delivery, and
 * therefore without ever passing through the platform's money path. Neither
 * spends the monthly quota. Exported so the test and the panel copy name the
 * same two words this meter does, rather than each keeping its own list.
 */
export const QUOTA_EXEMPT_STATUSES = ["cancelled", "rejected"] as const;
/** A till sale never came through the store, and an exchange is the same sale again (ق-437). */
export const QUOTA_EXEMPT_SOURCES = ["pos", "exchange"] as const;

interface PlanSummary {
  id: string;
  code: string;
  name: string;
  monthlyPriceIqd: number;
  commissionBps: number;
  limits: Record<PlanFeatureCode, number>;
  /** ل-13: the features this plan opens, and those still open until their day (ق-511). */
  switches: Record<PlanSwitchCode, boolean>;
  /** ق-511: the day each feature stops that a larger plan opened and this one does not. */
  stopping: StoppingDays;
  /**
   * Phase 30: the published version these terms come from; null only for an unversioned fallback.
   */
  version: number | null;
}

/**
 * Phase 30, ق-415 — terms come from the version the running period was paid under, not the plan
 * row. The plan row (and plan_features) is the latest published terms, which is what the catalogue
 * sells; a merchant who subscribed earlier keeps his until he renews.
 */
function versionSummary(
  plan: { id: string; code: string; name: string },
  version: PlanTerms,
  stopping: StoppingDays,
  now: Date
): PlanSummary {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    monthlyPriceIqd: version.monthlyPriceIqd,
    commissionBps: version.commissionBps,
    limits: limitsFrom(version.limits),
    switches: openUntilTheirDay(switchesFrom(version.limits), stopping, now),
    stopping,
    version: version.version,
  };
}

/**
 * The terms a plan currently sells, as a version snapshot (`limits` as stored on plan_versions).
 */
export async function currentTerms(tx: Prisma.TransactionClient, planId: string) {
  const plan = await tx.plan.findUniqueOrThrow({
    where: { id: planId },
    select: {
      monthlyPriceIqd: true,
      commissionBps: true,
      features: { select: { featureCode: true, limitValue: true } },
    },
  });
  return {
    monthlyPriceIqd: plan.monthlyPriceIqd,
    commissionBps: plan.commissionBps,
    limits: Object.fromEntries(
      plan.features.map((feature) => [feature.featureCode, feature.limitValue])
    ) as Record<string, number>,
  };
}

/**
 * Publishes the plan's current terms as its next version. Called inside the transaction that
 * changed them.
 */
export async function publishPlanVersion(tx: Prisma.TransactionClient, planId: string) {
  const latest = await tx.planVersion.findFirst({
    where: { planId },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const terms = await currentTerms(tx, planId);
  return tx.planVersion.create({
    data: { planId, version: (latest?.version ?? 0) + 1, ...terms },
    select: { version: true },
  });
}

export function planSummary(plan: {
  id: string;
  code: string;
  name: string;
  monthlyPriceIqd: number;
  commissionBps: number;
  features: { featureCode: string; limitValue: number }[];
}): PlanSummary {
  const stored = Object.fromEntries(
    plan.features.map((feature) => [feature.featureCode, feature.limitValue])
  );
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    monthlyPriceIqd: plan.monthlyPriceIqd,
    commissionBps: plan.commissionBps,
    limits: limitsFrom(stored),
    switches: switchesFrom(stored),
    stopping: {},
    version: null,
  };
}

/**
 * ق-239 — A READ MUST NOT DEPEND ON A SWEEPER HAVING RUN.
 *
 * `activePlanForMerchant` refuses a subscription whose `endsAt` has passed, and until
 * now the only thing standing between a merchant and NO_ACTIVE_SUBSCRIPTION on
 * every single call — a dead dashboard AND a dead storefront checkout — was
 * how recently `trial-expiry` happened to have swept. That was a ten-minute
 * window. ق-239 put the eight periodic jobs on one half-hourly tick, which
 * would have widened it to thirty; the honest fix is not to run the sweeper
 * faster but to stop the ANSWER depending on it.
 *
 * So a lapsed trial resolves to the free plan HERE, which is exactly the row
 * the sweeper would write. The job still runs and still writes it — it
 * materialises the state rather than producing it, which is what a background
 * job should ever be.
 *
 * NARROW ON PURPOSE. Only an `active` row whose `endsAt` has passed earns the
 * fallback. A subscription the owner deliberately deactivated is not a lapsed
 * trial, and must keep refusing: silently handing it the free plan would undo
 * a deliberate act by the one person entitled to make it.
 */
async function planAfterLapse(client: DbClient, merchantId: string, now: Date) {
  const lapsed = await client.merchantSubscription.findFirst({
    where: { merchantId, status: "active", endsAt: { lte: now } },
    orderBy: { startedAt: "desc" },
    select: { id: true },
  });
  if (!lapsed) return null;
  const fallback = await client.plan.findFirst({
    where: { code: DEFAULT_PLAN_CODE, isActive: true },
    select: {
      id: true,
      code: true,
      name: true,
      monthlyPriceIqd: true,
      commissionBps: true,
      features: { select: { featureCode: true, limitValue: true } },
    },
  });
  // And if the free plan itself is missing or archived, the refusal below is
  // the right answer: that is a platform misconfiguration, not a lapsed trial.
  return fallback && planSummary(fallback);
}

export async function activePlanForMerchant(
  client: DbClient,
  merchantId: string,
  now: Date = new Date()
): Promise<PlanSummary> {
  const subscription = await client.merchantSubscription.findFirst({
    where: { merchantId, status: "active", OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    orderBy: { startedAt: "desc" },
    select: {
      id: true,
      featuresStopping: true,
      plan: { select: { id: true, code: true, name: true } },
    },
  });
  if (subscription) {
    const { current } = await subscriptionTerms(client, subscription.id, now);
    const stopping = stoppingDays(subscription.featuresStopping);
    return versionSummary(subscription.plan, current, stopping, now);
  }

  const fallback = await planAfterLapse(client, merchantId, now);
  if (fallback) return fallback;
  throw new HttpError(
    403,
    "NO_ACTIVE_SUBSCRIPTION",
    "لا يوجد اشتراك نشط لهذا التاجر؛ راجِع إدارة المنصة."
  );
}
