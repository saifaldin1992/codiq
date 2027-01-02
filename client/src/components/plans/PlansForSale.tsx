/**
 * ق-503 — the plans as they are sold, by the month or the year: on the home page and on «أسعار
 * الباقات». A visitor's button opens the sign-up page with that plan; a signed-in merchant's asks
 * for it in his name. Everything shown is the published plan itself, as the owner's screen has it.
 */
import "@/i18n/for-plans"; // first: its words
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { t } from "@/i18n";
import { optional } from "@/lib/net";
import type { LoadState, Offer, PublicPlan } from "@/lib/offer";
import { type BillingCycle, PlanCard } from "./PlanCard";
import { PlanMove } from "./PlanMove";
import { freeMonths, largestSold } from "./plan-words";
import { usePlanRequest } from "./use-plan-request";

/**
 * The plan of who is signed in as a merchant, which may be one the prices do not show (ق-558); a
 * visitor is the expected case, so silent.
 */
function useMyPlan() {
  const [plan, setPlan] = useState<{ code: string; monthlyPriceIqd: number } | null>(null);
  useEffect(() => {
    void optional<{ plan?: { code: string; monthlyPriceIqd: number } }>(
      "/api/merchant/subscription"
    ).then((answer) => setPlan(answer?.plan ?? null));
  }, []);
  return plan;
}

function CycleChoice(props: {
  cycle: BillingCycle;
  onCycle: (cycle: BillingCycle) => void;
  monthsFree: number;
}) {
  const choice = (cycle: BillingCycle) => ({
    type: "button" as const,
    size: "sm" as const,
    variant: props.cycle === cycle ? ("default" as const) : ("ghost" as const),
    "aria-pressed": props.cycle === cycle,
    onClick: () => props.onCycle(cycle),
  });
  return (
    <div
      role="group"
      aria-label={t("plans.cycle")}
      className="mx-auto flex w-fit items-center gap-1 rounded-full bg-codiq-surface p-1 shadow-sm"
    >
      <Button {...choice("monthly")}>{t("plans.monthly")}</Button>
      <Button {...choice("annual")}>
        {t("plans.annual")}
        {props.monthsFree > 0 ? (
          <Badge tone="success" size="sm">
            {freeMonths(props.monthsFree)}
          </Badge>
        ) : null}
      </Button>
    </div>
  );
}

function ChoosePlan({ plan }: { plan: PublicPlan }) {
  const [, navigate] = useLocation();
  return (
    <Button
      data-testid={`plan-cta-${plan.code}`}
      variant={plan.isRecommended ? "default" : "secondary"}
      className="w-full"
      onClick={() => navigate(`/signup?plan=${encodeURIComponent(plan.code)}`)}
    >
      {t(plan.monthlyPriceIqd === 0 ? "plans.start" : "plans.choose")}
    </Button>
  );
}

export function PlansForSale(props: { offer: Offer; state: LoadState; onRetry: () => void }) {
  const { plans } = props.offer;
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const ask = usePlanRequest();
  const mine = useMyPlan();
  if (props.state === "loading")
    return (
      <LoadingLine className="text-center" testId="plans-loading">
        {t("plans.loading")}
      </LoadingLine>
    );
  if (props.state === "failed")
    return <NotRead why={t("plans.failed")} onRetry={props.onRetry} testId="plans-error" />;
  if (plans.length === 0)
    return (
      <p data-testid="plans-empty" className="text-center text-sm text-codiq-text-secondary">
        {t("plans.none")}
      </p>
    );
  const monthsFree = Math.max(...plans.map((plan) => plan.annualMonthsFree));
  return (
    <div className="space-y-6">
      {plans.some((plan) => plan.annualPriceIqd > 0) ? (
        <CycleChoice cycle={cycle} onCycle={setCycle} monthsFree={monthsFree} />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => (
          <PlanCard key={plan.code} plan={plan} cycle={cycle} like={largestSold(plans)}>
            {mine ? (
              <PlanMove plan={plan} mine={mine} ask={ask} wide />
            ) : (
              <ChoosePlan plan={plan} />
            )}
          </PlanCard>
        ))}
      </div>
    </div>
  );
}
