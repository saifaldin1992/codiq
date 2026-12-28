/**
 * ق-504 — «باقتي واشتراكي»: his plan and what he has used of it, the plan after it, every plan side
 * by side, and the request for another one, which waits for the platform's owner (phase 16).
 */
import "@/i18n/for-plans"; // first: its words
import { useEffect, useState } from "react";
import { FirstOffer } from "@/components/plans/FirstOffer";
import { MyPlanCard, type MyPlan } from "@/components/plans/MyPlanCard";
import { NextPlan } from "@/components/plans/NextPlan";
import { PlanMove } from "@/components/plans/PlanMove";
import { PlanTable } from "@/components/plans/PlanTable";
import { type PlanRequest, usePlanRequest } from "@/components/plans/use-plan-request";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { optional } from "@/lib/net";
import type { PublicPlan } from "@/lib/offer";
import { FIRST_OFFER } from "@shared/plans/first-offer";
import { nextPlan } from "@shared/plans/order-limit";

/** The plans on sale; without them the page still says what he has. */
function useSoldPlans() {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  useEffect(() => {
    void optional<{ plans?: PublicPlan[] }>("/api/public/plans").then((answer) =>
      setPlans(answer?.plans ?? [])
    );
  }, []);
  return plans;
}

function ChangePlan(props: { plans: PublicPlan[]; mine: MyPlan["plan"]; ask: PlanRequest }) {
  if (props.plans.length === 0) return null;
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-bold text-codiq-text">{t("plans.change")}</h2>
      <p className="text-sm leading-7 text-codiq-text-secondary">{t("plans.change.hint")}</p>
      <div className="flex flex-wrap items-start gap-3">
        {props.plans.map((plan) => (
          <div key={plan.code}>
            <PlanMove plan={plan} mine={props.mine} ask={props.ask} />
          </div>
        ))}
      </div>
    </Card>
  );
}

export function SubscriptionPanel() {
  const { view, reload, unread } = usePanelRead<MyPlan>("/api/merchant/subscription");
  const plans = useSoldPlans();
  const ask = usePlanRequest();
  if (unread) return <NotRead why={unread} onRetry={() => void reload()} />;
  if (!view) return <LoadingLine />;
  const orders = view.entitlements.find((row) => row.feature === "max_monthly_orders");
  const next = nextPlan(plans, {
    monthlyPriceIqd: view.plan.monthlyPriceIqd,
    limit: orders?.limit ?? 0,
    used: orders?.used ?? 0,
  });
  const offered = plans.find((plan) => plan.code === FIRST_OFFER.planCode);
  const others = plans.filter((plan) => plan.code !== view.plan.code && plan.code !== next?.code);
  return (
    <div className="max-w-5xl space-y-5">
      {offered ? <FirstOffer offer={view.offer} plan={offered.name} /> : null}
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <MyPlanCard mine={view} onRefresh={() => void reload()} />
        {next ? <NextPlan plan={next} mine={view.plan} ask={ask} /> : null}
      </div>
      {plans.length > 1 ? <PlanTable plans={plans} marked={view.plan.code} prices /> : null}
      <ChangePlan plans={others} mine={view.plan} ask={ask} />
    </div>
  );
}
