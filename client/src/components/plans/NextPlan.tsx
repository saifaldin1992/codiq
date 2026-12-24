/**
 * ق-504 — the plan after his own, beside it: on a computer the whole card, on a phone one line
 * that opens to it. «ارفع باقتك» in the notice above leads here.
 */
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { PlanCard } from "./PlanCard";
import { PlanMove } from "./PlanMove";
import { opens, ordersText, productsText, type SoldPlan } from "./plan-words";
import type { PlanRequest } from "./use-plan-request";

export const NEXT_PLAN = "next-plan";

export function NextPlan(props: {
  plan: SoldPlan;
  mine: { code: string; monthlyPriceIqd: number };
  ask: PlanRequest;
}) {
  const { plan } = props;
  const [open, setOpen] = useState(false);
  const gives = { orders: ordersText(plan), products: productsText(plan) };
  return (
    <div id={NEXT_PLAN} className="scroll-mt-24">
      {open ? null : (
        <Card className="p-0 lg:hidden">
          <button
            type="button"
            data-testid="next-plan-open"
            aria-expanded={false}
            onClick={() => setOpen(true)}
            className="flex w-full items-center justify-between gap-3 p-4 text-start"
          >
            <span className="space-y-1">
              <strong className="block font-bold text-codiq-text">
                {t("plans.next", { plan: plan.name })}
              </strong>
              <span className="block text-sm text-codiq-text-secondary">
                {t(
                  opens(plan, "custom_domain") ? "plans.next.withDomain" : "plans.next.with",
                  gives
                )}
              </span>
            </span>
            <ChevronDown className="h-5 w-5 shrink-0 text-codiq-accent" aria-hidden="true" />
          </button>
        </Card>
      )}
      <div className={cn("h-full", !open && "max-lg:hidden")}>
        <PlanCard plan={plan} cycle="monthly">
          <PlanMove plan={plan} mine={props.mine} ask={props.ask} wide />
        </PlanCard>
      </div>
    </div>
  );
}
