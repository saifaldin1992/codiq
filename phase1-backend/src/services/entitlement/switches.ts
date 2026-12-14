/**
 * Ideas study ل-13 — the features a plan opens. The basics are in every plan; a custom domain,
 * custom team roles, bundles and integrations are opened by the plans that say so. A write into a
 * locked one is refused by name (PLAN_FEATURE_LOCKED); reading stays open, so the screen can show
 * the feature greyed with «ترقية» beside it.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { activePlanForMerchant, SWITCH_LABELS, type PlanSwitchCode } from "./plans.js";

export async function assertPlanSwitch(merchantId: string, code: PlanSwitchCode) {
  const plan = await activePlanForMerchant(prisma, merchantId);
  if (plan.switches[code]) return;
  throw new HttpError(
    403,
    "PLAN_FEATURE_LOCKED",
    `«${SWITCH_LABELS[code]}» ليست في باقة «${plan.name}». رقِّ باقتك لتستعملها.`
  );
}

/** What the merchant's plan opens, for the screens that grey out what it does not. */
export async function planSwitchesView(merchantId: string) {
  const plan = await activePlanForMerchant(prisma, merchantId);
  return { planName: plan.name, switches: plan.switches };
}
