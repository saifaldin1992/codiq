/**
 * ق-560 — over every screen of the dashboard: twenty sales are left at the till this month, or
 * five, or it is full and the till sells to the end of the day, or waits for the next month.
 */
import "@/i18n/for-plans"; // first: its words
import { t } from "@/i18n";
import { planTitle } from "@shared/plans/plan-name";
import type { TillLevel } from "@shared/plans/till-month";
import { MonthLine } from "./MonthLine";
import { countedSales } from "./plan-words";

export type TillMonth = {
  level: TillLevel;
  used: number;
  limit: number;
  /** The plan whose till would take him further; null when none is sold. */
  next: { code: string; name: string } | null;
};

function words({ level, used, limit }: TillMonth) {
  if (level === "closed") return { title: t("plans.till.closed"), text: t("plans.till.back") };
  const all = { limit: countedSales(limit) };
  if (level === "reached")
    return { title: t("plans.till.reached", all), text: t("plans.till.today") };
  return {
    title: t("plans.till.left", { left: countedSales(limit - used) }),
    text: t("plans.till.then", all),
  };
}

export function TillMonthNotice({ month, storeSlug }: { month: TillMonth; storeSlug: string }) {
  const { level, next } = month;
  return (
    <MonthLine
      name="till-month"
      level={level}
      full={level === "closed"}
      {...words(month)}
      raise={next && t("plans.raise", { plan: planTitle(next.name) })}
      storeSlug={storeSlug}
    />
  );
}
