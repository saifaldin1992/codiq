/**
 * ق-504 — over every screen of the dashboard: the month's orders are nearly used, or they are and
 * the store takes no more. The mail that was sent says the same (order-limit-message.ts).
 */
import "@/i18n/for-plans"; // first: its words
import { t } from "@/i18n";
import { countedOrders } from "@/lib/offer";
import { type LimitLevel, usedPercent } from "@shared/plans/order-limit";
import { MonthLine } from "./MonthLine";

export type OrderLimit = {
  level: LimitLevel;
  used: number;
  limit: number;
  /** The plan that would take him further; null when none is sold. */
  next: { code: string; name: string } | null;
};

const words = {
  near: ({ used, limit }: OrderLimit) => ({
    title: t("plans.limit.near", { percent: usedPercent(used, limit) }),
    text: t("plans.limit.left", {
      left: countedOrders(limit - used),
      limit: countedOrders(limit),
    }),
  }),
  reached: ({ next }: OrderLimit) => ({
    title: t("plans.limit.reached"),
    text: t(next ? "plans.limit.back" : "plans.limit.backAlone"),
  }),
};

export function OrderLimitNotice({ limit, storeSlug }: { limit: OrderLimit; storeSlug: string }) {
  return (
    <MonthLine
      name="order-limit"
      level={limit.level}
      full={limit.level === "reached"}
      {...words[limit.level](limit)}
      raise={limit.next && t("plans.limit.raise")}
      storeSlug={storeSlug}
    />
  );
}
