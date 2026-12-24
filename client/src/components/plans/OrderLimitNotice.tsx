/**
 * ق-504 — over every screen of the dashboard: the month's orders are nearly used, or they are and
 * the store takes no more. The mail that was sent says the same (order-limit-message.ts).
 */
import "@/i18n/for-plans"; // first: its words
import { CircleAlert, TriangleAlert } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { useStorePage } from "@/lib/may";
import { countedOrders } from "@/lib/offer";
import { cn } from "@/lib/utils";
import { type LimitLevel, usedPercent } from "@shared/plans/order-limit";
import { NEXT_PLAN } from "./NextPlan";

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
  const [, navigate] = useLocation();
  const plansPage = useStorePage(storeSlug)("settings/subscription");
  const { title, text } = words[limit.level](limit);
  const reached = limit.level === "reached";
  const Mark = reached ? CircleAlert : TriangleAlert;
  const toNextPlan = () => {
    const card = document.getElementById(NEXT_PLAN);
    if (card) card.scrollIntoView({ block: "center" });
    else navigate(plansPage);
  };
  return (
    <div
      role={reached ? "alert" : "status"}
      data-testid={`order-limit-${limit.level}`}
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm",
        reached
          ? "bg-codiq-danger-soft text-codiq-danger"
          : "bg-codiq-warning-soft text-codiq-warning"
      )}
    >
      <Mark className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-bold">{title}</p>
        <p className="mt-0.5 leading-6">{text}</p>
      </div>
      {limit.next ? (
        <Button size="sm" onClick={toNextPlan} data-testid="order-limit-raise">
          {t("plans.limit.raise")}
        </Button>
      ) : null}
    </div>
  );
}
