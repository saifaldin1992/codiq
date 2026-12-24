/** The button that asks for `plan`, for a merchant who is on `mine`; a refusal is under it. */
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import type { SoldPlan } from "./plan-words";
import type { PlanRequest } from "./use-plan-request";

type Mine = { code: string; monthlyPriceIqd: number };

export function PlanMove(props: { plan: SoldPlan; mine: Mine; ask: PlanRequest; wide?: boolean }) {
  const { plan, mine, ask, wide } = props;
  const place = wide ? "w-full" : undefined;
  if (plan.code === mine.code)
    return (
      <Button data-testid={`plan-cta-${plan.code}`} disabled variant="tertiary" className={place}>
        {t("plans.yours")}
      </Button>
    );
  const raise = plan.monthlyPriceIqd > mine.monthlyPriceIqd;
  return (
    <>
      <Button
        data-testid={`plan-cta-${plan.code}`}
        disabled={ask.busy}
        variant={raise && wide ? "default" : "outline"}
        className={place}
        onClick={() => void ask.request(plan.code)}
      >
        {t(raise ? "plans.raise" : "plans.lower", { plan: plan.name })}
      </Button>
      {ask.failure?.plan === plan.code ? (
        <p role="alert" className="mt-2 text-xs font-bold text-codiq-danger">
          {ask.failure.text}
        </p>
      ) : null}
    </>
  );
}
