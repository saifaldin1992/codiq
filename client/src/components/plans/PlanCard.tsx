/** ق-503 — one plan as it is sold: its price for the month or the year, and what it gives. */
import type { ReactNode } from "react";
import { Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import { cn } from "@/lib/utils";
import { planTitle } from "@shared/plans/plan-name";
import {
  codesText,
  opens,
  ordersText,
  productsText,
  salesText,
  type SoldPlan,
  staffText,
} from "./plan-words";

export type BillingCycle = "monthly" | "annual";

function Line({ on = true, children }: { on?: boolean; children: ReactNode }) {
  const Mark = on ? Check : X;
  return (
    <li className={cn("flex items-center gap-2", !on && "text-codiq-text-muted")}>
      <Mark
        className={cn("h-4 w-4 shrink-0", on && "text-codiq-success")}
        strokeWidth={3}
        aria-hidden="true"
      />
      <span>
        {children}
        {on ? null : <span className="sr-only">: {t("plans.no")}</span>}
      </span>
    </li>
  );
}

function Price({ plan, cycle }: { plan: SoldPlan; cycle: BillingCycle }) {
  const yearly = cycle === "annual" && plan.annualPriceIqd > 0 && !plan.byAgreement;
  const amount = yearly ? plan.annualPriceIqd : plan.monthlyPriceIqd;
  return (
    <div className="cq-price" key={cycle}>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-3xl font-bold text-codiq-text">
          {amount === 0
            ? t("plans.free")
            : plan.byAgreement
              ? t("plans.from", { price: num(amount) })
              : num(amount)}
        </span>
        {amount === 0 ? null : (
          <span className="text-sm text-codiq-text-muted">
            {t(yearly ? "plans.perYear" : "plans.perMonth")}
          </span>
        )}
      </p>
      {cycle === "annual" ? (
        <p className="min-h-5 text-sm font-semibold text-codiq-success">
          {yearly && plan.annualPriceIqd < plan.monthlyPriceIqd * 12
            ? t("plans.insteadOf", { price: iqd(plan.monthlyPriceIqd * 12) })
            : null}
        </p>
      ) : null}
    </div>
  );
}

/** What it gives; one agreed with the merchant names the plan whose features it has. */
function Gives({ plan, like }: { plan: SoldPlan; like?: string }) {
  if (plan.byAgreement)
    return (
      <>
        <Line>
          <strong className="font-bold">{t("plans.agreed.limits")}</strong>
        </Line>
        {like ? <Line>{t("plans.agreed.features", { plan: planTitle(like) })}</Line> : null}
      </>
    );
  return (
    <>
      <Line>
        <strong className="font-bold">{t("plans.orders", { orders: ordersText(plan) })}</strong>
      </Line>
      <Line>{salesText(plan)}</Line>
      <Line>{productsText(plan)}</Line>
      <Line>{staffText(plan)}</Line>
      <Line>{codesText(plan)}</Line>
      <Line on={opens(plan, "custom_domain")}>{t("plans.domain")}</Line>
    </>
  );
}

export function PlanCard(props: {
  plan: SoldPlan;
  cycle: BillingCycle;
  /** The largest plan sold, for the one agreed with a merchant. */
  like?: string;
  children: ReactNode;
}) {
  const { plan, cycle } = props;
  return (
    <Card
      data-testid={`landing-plan-${plan.code}`}
      data-recommended={plan.isRecommended ? "true" : "false"}
      className={cn(
        "flex h-full flex-col gap-3 text-start",
        plan.isRecommended && "border-codiq-accent ring-2 ring-codiq-accent"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-codiq-text">{plan.name}</h3>
        {plan.isRecommended ? (
          <Badge tone="accent" data-testid={`landing-plan-recommended-${plan.code}`}>
            {t("plans.recommended")}
          </Badge>
        ) : null}
      </div>
      <Price plan={plan} cycle={cycle} />
      <ul className="space-y-2 text-sm text-codiq-text">
        <Gives plan={plan} like={props.like} />
      </ul>
      <div className="mt-auto pt-2">{props.children}</div>
    </Card>
  );
}
