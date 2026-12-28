/**
 * ق-504 — how near a merchant is to his plan's orders for the month, and the plan that would take
 * him further. The mail, the line over his dashboard and the bars on «باقتي واشتراكي» all ask here.
 */
export const LIMIT_NEAR_PERCENT = 80;

export type LimitLevel = "near" | "reached";

export function limitLevel(used: number, limit: number): LimitLevel | null {
  if (used >= limit) return "reached";
  return used * 100 >= limit * LIMIT_NEAR_PERCENT ? "near" : null;
}

/** Whole percent, never rounded up to a limit he has not reached. */
export const usedPercent = (used: number, limit: number) =>
  limit > 0 ? Math.min(100, Math.floor((used * 100) / limit)) : 100;

type SoldPlan = { monthlyPriceIqd: number; limits: Record<string, number> };

/** The cheapest plan above his that takes more of a month's count than his limit and his use. */
export function nextPlan<T extends SoldPlan>(
  plans: T[],
  now: { monthlyPriceIqd: number; limit: number; used: number },
  counted = "max_monthly_orders"
): T | null {
  const above = plans.filter(
    (plan) =>
      plan.monthlyPriceIqd > now.monthlyPriceIqd &&
      (plan.limits[counted] ?? 0) > Math.max(now.limit, now.used)
  );
  return above.sort((a, b) => a.monthlyPriceIqd - b.monthlyPriceIqd)[0] ?? null;
}
