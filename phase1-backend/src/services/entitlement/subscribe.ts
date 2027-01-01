/**
 * Plans and entitlements — subscribe. Split verbatim from
 * entitlement.service.ts (review batch 4, ت-٢);
 * entitlement.service.ts re-exports what it always exported.
 */
import { TRIAL_PLAN_CODE, trialEnds, trialMonthEnds } from "../../../../shared/plans/trial.js";
import { billingSummary } from "./billing.js";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import {
  type DbClient,
  activePlanForMerchant,
  PLAN_FEATURE_CODES,
  FEATURE_LABELS,
} from "./plans.js";
import { merchantUsage } from "./usage.js";
import { effectiveLimit } from "./platform-cap.js";
import { nextMonthPrices, offerViews } from "./first-offer.js";
import { termsChanges } from "./renewal-notice.js";
import { comingTerms, subscriptionTerms } from "./terms.js";

/**
 * The plan auto-assigned to every new merchant; archiving it is refused (DEFAULT_PLAN_PROTECTED).
 */
export const DEFAULT_PLAN_CODE = "free";

export { TRIAL_PLAN_CODE };

/**
 * Every new merchant starts on the FREE MONTH (ق-128); idempotent inside the
 * creation transaction.
 *
 * The trial is a normal subscription row with an `endsAt`: the day its features stop, a week
 * after the free month's own last day (shared/plans/trial.ts).
 *
 * IT FALLS BACK TO FREE if growth is missing or archived, rather than throwing.
 * A merchant must never fail to register because a PLAN was archived; landing on
 * free is a smaller wrong than being unable to sign up at all.
 *
 * THE EXPIRY JOB IS NOT OPTIONAL. `activePlanForMerchant` refuses a row whose
 * `endsAt` has passed, so a lapsed trial with no replacement means
 * NO_ACTIVE_SUBSCRIPTION on every call — a dead dashboard AND a dead storefront
 * checkout. `trial-expiry-scanner.ts` is what makes this line safe to write.
 */
export async function subscribeMerchantToDefaultPlan(
  client: DbClient,
  merchantId: string,
  now = new Date()
): Promise<void> {
  const existing = await client.merchantSubscription.findFirst({
    where: { merchantId, status: "active" },
    select: { id: true },
  });
  if (existing) return;
  const trialPlan = await client.plan.findUnique({
    where: { code: TRIAL_PLAN_CODE },
    select: { id: true, isActive: true },
  });
  if (trialPlan?.isActive) {
    await client.merchantSubscription.create({
      data: {
        merchantId,
        planId: trialPlan.id,
        status: "active",
        endsAt: trialEnds(now),
      },
    });
    return;
  }
  const freePlan = await client.plan.findUnique({
    where: { code: DEFAULT_PLAN_CODE },
    select: { id: true, isActive: true },
  });
  if (!freePlan || !freePlan.isActive)
    throw new HttpError(500, "DEFAULT_PLAN_MISSING", "لا توجد باقة افتراضيّة. راجع فريق المنصّة.");
  await client.merchantSubscription.create({
    data: { merchantId, planId: freePlan.id, status: "active" },
  });
}

/**
 * ق-181 — the trial is named, and its end is a date the merchant can read.
 *
 * A trial row is a normal subscription with `endsAt` (ق-128), so before this
 * the merchant saw the plan's name and its monthly price, and was never told the
 * month was free, or when it ended, or that he would be moved to the free plan
 * in silence. `isTrial` is the trial plan WITH an end date: an owner-assigned
 * subscription has none. `trialEndsAt` is the month's last day and `endsAt` the
 * end of the week after it, when he is moved (ق-558).
 */
export function subscriptionSummary(
  row: { endsAt: Date | null; plan: { code: string } } | null,
  now = new Date()
) {
  const endsAt = row?.endsAt ?? null;
  const isTrial = row?.plan.code === TRIAL_PLAN_CODE && endsAt !== null;
  const trialEndsAt = isTrial ? trialMonthEnds(endsAt) : null;
  const until = trialEndsAt ?? endsAt;
  const daysLeft = until
    ? Math.max(0, Math.ceil((until.valueOf() - now.valueOf()) / 86_400_000))
    : null;
  return { endsAt, trialEndsAt, isTrial, daysLeft, afterTrialPlanCode: DEFAULT_PLAN_CODE };
}

/**
 * ق-415: what the next payment costs, and the first day the price or the limits will be others —
 * a null day is the day of that payment.
 * Null where nothing is due: the free plan, the free month.
 */
async function renewalView(row: { id: string; paidThrough: Date | null } | null) {
  if (!row?.paidThrough) return null;
  const terms = await subscriptionTerms(prisma, row.id);
  const coming = comingTerms(terms);
  return {
    dueAt: row.paidThrough,
    monthlyPriceIqd: (await nextMonthPrices(prisma, [terms])).get(row.id)!,
    coming: coming && {
      from: coming.from,
      /** Already paid for: it begins on its day with nothing more to pay. */
      paid: coming.paid,
      monthlyPriceIqd: coming.terms.monthlyPriceIqd,
      changes: termsChanges(terms.current, coming.terms),
    },
  };
}

export async function merchantEntitlementsView(merchantId: string) {
  const plan = await activePlanForMerchant(prisma, merchantId);
  const usage = await merchantUsage(prisma, merchantId);
  const row = await prisma.merchantSubscription.findFirst({
    where: { merchantId, status: "active", OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] },
    orderBy: { startedAt: "desc" },
    select: { id: true, endsAt: true, paidThrough: true, plan: { select: { code: true } } },
  });
  return {
    plan: {
      code: plan.code,
      name: plan.name,
      monthlyPriceIqd: plan.monthlyPriceIqd,
      version: plan.version,
    },
    // ل-13: what the plan opens, the switches the comparison and the greyed screens read.
    switches: plan.switches,
    subscription: subscriptionSummary(row),
    // Phase 30: paid until when, and whether he is late (ق-269).
    billing: billingSummary(row),
    renewal: await renewalView(row),
    // ق-561: the first merchants' offer: its price, its last day and the seats left.
    offer:
      (await offerViews(prisma, [{ id: merchantId, planCode: plan.code }])).get(merchantId) ?? null,
    entitlements: await Promise.all(
      PLAN_FEATURE_CODES.map(async (code) => ({
        feature: code,
        label: FEATURE_LABELS[code],
        limit: await effectiveLimit(prisma, plan, code),
        used: usage[code],
      }))
    ),
  };
}
