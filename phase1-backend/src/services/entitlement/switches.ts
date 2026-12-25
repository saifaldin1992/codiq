/**
 * Ideas study ل-13 — the features a plan opens. The basics are in every plan; a custom domain,
 * custom team roles, bundles and integrations are opened by the plans that say so. A write into a
 * locked one is refused by name (PLAN_FEATURE_LOCKED); reading stays open, so the screen can show
 * the feature greyed with «ترقية» beside it.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import {
  activePlanForMerchant,
  SWITCH_LABELS,
  type DbClient,
  type PlanSwitchCode,
} from "./plans.js";
import { stoppingDays } from "./stopping-days.js";

export async function assertPlanSwitch(merchantId: string, code: PlanSwitchCode) {
  const plan = await activePlanForMerchant(prisma, merchantId);
  if (!plan.switches[code]) throw locked(plan.name, code);
}

const locked = (planName: string, code: PlanSwitchCode) =>
  new HttpError(
    403,
    "PLAN_FEATURE_LOCKED",
    `«${SWITCH_LABELS[code]}» ليست في باقة «${planName}». رقِّ باقتك لتستعملها.`
  );

/**
 * ق-511: has the feature stopped where it is USED? Only one a smaller plan took, once its day has
 * passed (features-stopping.ts). One read for everyone else.
 */
export async function featureStopped(
  whose: { id: string } | { stores: { some: { id: string } } },
  code: PlanSwitchCode,
  { client = prisma, now = new Date() }: { client?: DbClient; now?: Date } = {}
): Promise<boolean> {
  const held = await client.merchantSubscription.findFirst({
    where: { merchant: whose, status: "active" },
    orderBy: { startedAt: "desc" },
    select: { merchantId: true, featuresStopping: true },
  });
  const day = stoppingDays(held?.featuresStopping)[code];
  if (!held || !day || day > now) return false;
  // The plan itself may have opened it since: a newer version, bought with a renewal.
  return !(await activePlanForMerchant(client, held.merchantId, now)).switches[code];
}

/** The same, for a place that knows the store and not whose it is. */
export const storeFeatureStopped = (storeId: string, code: PlanSwitchCode, client?: DbClient) =>
  featureStopped({ stores: { some: { id: storeId } } }, code, { client });

/** For a caller that is refused by name rather than served less: an API key. */
export async function assertFeatureRuns(merchantId: string, code: PlanSwitchCode) {
  if (!(await featureStopped({ id: merchantId }, code))) return;
  throw locked((await activePlanForMerchant(prisma, merchantId)).name, code);
}

/** What the merchant's plan opens, for the screens that grey out what it does not. */
export async function planSwitchesView(merchantId: string) {
  const plan = await activePlanForMerchant(prisma, merchantId);
  return { planName: plan.name, switches: plan.switches };
}
