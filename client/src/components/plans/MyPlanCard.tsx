/** ق-504 — the merchant's plan: its name, what he pays and when, and what he has used of it. */
import { RefreshButton } from "@/components/RefreshButton";
import { RenewalTerms, type Renewal } from "@/components/account/RenewalTerms";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { day, iqd } from "@/lib/locale";
import type { FirstOfferView } from "@shared/plans/first-offer";
import { planTitle } from "@shared/plans/plan-name";
import { type Entitlement, UsageBars } from "./UsageBars";

export type MyPlan = {
  plan: { code: string; name: string; monthlyPriceIqd: number };
  subscription: { endsAt: string | null; trialEndsAt: string | null; isTrial: boolean };
  renewal: Renewal | null;
  /** ق-561: the first merchants' offer, while it is his to take or his price. */
  offer: FirstOfferView | null;
  entitlements: Entitlement[];
};

/** ق-181, ق-558: a free month is called one, with its last day and the week that follows it. */
function whenText({ subscription: { endsAt, trialEndsAt }, renewal }: MyPlan) {
  if (trialEndsAt && endsAt)
    return new Date(trialEndsAt) > new Date()
      ? t("plans.mine.trial", { date: day(trialEndsAt) })
      : t("plans.mine.trialOver", { date: day(endsAt) });
  return renewal ? t("plans.mine.renews", { date: day(renewal.dueAt) }) : null;
}

export function MyPlanCard({ mine, onRefresh }: { mine: MyPlan; onRefresh: () => void }) {
  const { plan, subscription, renewal, offer } = mine;
  const price = offer?.state === "held" ? offer.monthlyPriceIqd : plan.monthlyPriceIqd;
  const free = subscription.isTrial || plan.monthlyPriceIqd === 0;
  const when = whenText(mine);
  return (
    <Card className="space-y-5">
      <div data-testid="subscription-plan" className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-codiq-text">
            {t("plans.mine.name", { plan: planTitle(plan.name) })}
          </h2>
          {when ? (
            <p
              className="text-sm leading-7 text-codiq-text-secondary"
              data-testid={subscription.isTrial ? "subscription-trial" : undefined}
            >
              {when}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <p className="text-end">
            <strong className="font-display text-lg font-bold text-codiq-text">
              {free ? t("plans.free") : iqd(price)}
            </strong>
            {free ? null : (
              <span className="block text-xs text-codiq-text-muted">{t("plans.mine.monthly")}</span>
            )}
          </p>
          <RefreshButton iconOnly onClick={onRefresh} />
        </div>
      </div>
      {renewal?.coming ? <RenewalTerms renewal={renewal} priceNow={plan.monthlyPriceIqd} /> : null}
      <UsageBars rows={mine.entitlements} />
    </Card>
  );
}
