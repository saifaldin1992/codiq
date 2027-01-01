/**
 * Ideas study ل-13 — the features a plan opens. The basics are in every plan; a custom domain,
 * custom team roles, bundles and integrations are opened by the plans that say so. A write into a
 * locked one is refused by name (PLAN_FEATURE_LOCKED); reading stays open, so the screen can show
 * the feature greyed with «ترقية» beside it.
 */
import { planTitle } from "../../../../shared/plans/plan-name.js";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import {
  activePlanForMerchant,
  PLAN_SWITCH_CODES,
  SWITCH_LABELS,
  switchesFrom,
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
    `«${SWITCH_LABELS[code]}» ليست في ${planTitle(planName)}. رقِّ باقتك لتستعملها.`
  );

/** Does the merchant's plan open it now? For what works only while the plan does (ق-558). */
export const planOpens = async (client: DbClient, merchantId: string, code: PlanSwitchCode) =>
  (await activePlanForMerchant(client, merchantId)).switches[code];

/** The same, for a place that knows the store and not whose it is. */
export async function storeOpens(storeId: string, code: PlanSwitchCode, client: DbClient = prisma) {
  const { merchantId } = await client.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  return planOpens(client, merchantId, code);
}

/** Those of them whose plan opens it, for a worker's pass: one merchant at a time. */
export async function merchantsOpening(merchantIds: readonly string[], code: PlanSwitchCode) {
  const open = new Set<string>();
  for (const id of Array.from(new Set(merchantIds)))
    if (await planOpens(prisma, id, code)) open.add(id);
  return open;
}

/**
 * ق-511: has the feature stopped where it is USED? Only one a smaller plan took, once its day has
 * passed (features-stopping.ts), or one of a free month that is over (ق-558), whether or not the
 * sweeper has written it. One read for everyone else.
 */
async function featuresStopped(
  whose: { id: string } | { stores: { some: { id: string } } },
  codes: readonly PlanSwitchCode[],
  { client = prisma, now = new Date() }: { client?: DbClient; now?: Date } = {}
): Promise<PlanSwitchCode[]> {
  const held = await client.merchantSubscription.findFirst({
    where: { merchant: whose, status: "active" },
    orderBy: { startedAt: "desc" },
    select: { merchantId: true, featuresStopping: true, endsAt: true },
  });
  const days = stoppingDays(held?.featuresStopping);
  const over = held?.endsAt && held.endsAt <= now;
  const due = codes.filter((code) => {
    if (over) return true;
    const day = days[code];
    return day !== undefined && day <= now;
  });
  if (!held || due.length === 0) return [];
  // The plan itself may have opened it since: a newer version, bought with a renewal.
  const { switches } = await activePlanForMerchant(client, held.merchantId, now);
  return due.filter((code) => !switches[code]);
}

export const featureStopped = async (
  whose: Parameters<typeof featuresStopped>[0],
  code: PlanSwitchCode,
  options?: Parameters<typeof featuresStopped>[2]
) => (await featuresStopped(whose, [code], options)).length > 0;

/** The same, for a place that knows the store and not whose it is. */
export const storeFeatureStopped = (storeId: string, code: PlanSwitchCode, client?: DbClient) =>
  featureStopped({ stores: { some: { id: storeId } } }, code, { client });

/** Several of them, in the one read. */
export const storeFeaturesStopped = (storeId: string, codes: readonly PlanSwitchCode[]) =>
  featuresStopped({ stores: { some: { id: storeId } } }, codes);

/** For a caller that is refused by name rather than served less: an API key. */
export async function assertFeatureRuns(merchantId: string, code: PlanSwitchCode) {
  if (!(await featureStopped({ id: merchantId }, code))) return;
  throw locked((await activePlanForMerchant(prisma, merchantId)).name, code);
}

/** What the merchant's plan opens, for the screens that grey out what it does not. */
export async function planSwitchesView(merchantId: string) {
  const [plan, sold] = await Promise.all([
    activePlanForMerchant(prisma, merchantId),
    prisma.plan.findMany({
      where: { isActive: true, isListed: true, monthlyPriceIqd: { gt: 0 } },
      orderBy: { monthlyPriceIqd: "asc" },
      select: { name: true, features: { select: { featureCode: true, limitValue: true } } },
    }),
  ]);
  const opened = sold.map(({ name, features }) => ({
    name,
    switches: switchesFrom(
      Object.fromEntries(features.map((row) => [row.featureCode, row.limitValue]))
    ),
  }));
  /** ق-293: the smallest plan on sale that opens each one he does not have. */
  const openedBy = Object.fromEntries(
    PLAN_SWITCH_CODES.filter((code) => !plan.switches[code]).map((code) => [
      code,
      opened.find((one) => one.switches[code])?.name ?? null,
    ])
  ) as Partial<Record<PlanSwitchCode, string | null>>;
  return { planName: plan.name, switches: plan.switches, openedBy };
}
