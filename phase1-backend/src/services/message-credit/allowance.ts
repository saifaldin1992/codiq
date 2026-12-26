/**
 * ق-516 — how many codes each merchant's month begins with: his plan's, in the terms his running
 * period was paid under, or the free month's own number. A free month that has ended is the free
 * plan's, whether or not the sweeper has written it yet (ق-239). Nothing for a merchant who is on
 * no plan: the extra he bought still works.
 */
import type { DbClient } from "../entitlement/plans.js";
import { codesIn } from "../entitlement/plans.js";
import { DEFAULT_PLAN_CODE, TRIAL_PLAN_CODE } from "../entitlement/subscribe.js";
import { termsOf } from "../entitlement/terms.js";
import { creditSettings } from "./settings.js";

async function freePlansCodes(client: DbClient) {
  const plan = await client.plan.findUnique({
    where: { code: DEFAULT_PLAN_CODE },
    select: { code: true, features: { select: { featureCode: true, limitValue: true } } },
  });
  const terms = plan?.features.map((row) => [row.featureCode, row.limitValue]) ?? [];
  return codesIn(Object.fromEntries(terms), DEFAULT_PLAN_CODE);
}

export async function monthlyCodes(client: DbClient, merchantIds: string[], now: Date) {
  const [rows, { trialCodes }, freeCodes] = await Promise.all([
    client.merchantSubscription.findMany({
      where: { merchantId: { in: merchantIds }, status: "active" },
      orderBy: { startedAt: "desc" },
      select: { id: true, merchantId: true, endsAt: true, plan: { select: { code: true } } },
    }),
    creditSettings(client),
    freePlansCodes(client),
  ]);
  const terms = await termsOf(
    client,
    rows.map((row) => row.id),
    now
  );
  const codesOf = (merchantId: string) => {
    const his = rows.filter((row) => row.merchantId === merchantId);
    const running = his.find((row) => row.endsAt === null || row.endsAt > now);
    if (!running) return his.length ? freeCodes : 0;
    if (running.endsAt && running.plan.code === TRIAL_PLAN_CODE) return trialCodes;
    return codesIn(terms.get(running.id)?.current.limits ?? {}, running.plan.code);
  };
  return new Map(merchantIds.map((id) => [id, codesOf(id)]));
}
