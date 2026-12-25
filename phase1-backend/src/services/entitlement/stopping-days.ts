/** ق-511 — `merchant_subscriptions.features_stopping` as dates: switch code → the day it stops. */
import { PLAN_SWITCH_CODES, type PlanSwitchCode } from "../../../../shared/plans/switches.js";

export type StoppingDays = Partial<Record<PlanSwitchCode, Date>>;

export function stoppingDays(stored: unknown): StoppingDays {
  const days: StoppingDays = {};
  if (!stored || typeof stored !== "object") return days;
  for (const code of PLAN_SWITCH_CODES) {
    const day = new Date(String((stored as Record<string, unknown>)[code] ?? ""));
    if (!Number.isNaN(day.valueOf())) days[code] = day;
  }
  return days;
}
