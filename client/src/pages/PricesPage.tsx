/** ق-503 — «أسعار الباقات»: what each plan costs and everything in it, on a page of its own. */
import "@/i18n/for-plans"; // first: its words
import { Link } from "wouter";
import { PlansForSale } from "@/components/plans/PlansForSale";
import { PlanTable } from "@/components/plans/PlanTable";
import { SignupBar } from "@/components/signup/SignupBar";
import { buttonLook } from "@/components/ui/button";
import { t } from "@/i18n";
import { offerText, useOffer } from "@/lib/offer";

export default function PricesPage() {
  const { offer, state, load } = useOffer();
  const { plans } = offer;
  return (
    <div className="min-h-screen bg-codiq-canvas text-codiq-text">
      <SignupBar>
        <div className="flex items-center gap-4">
          <Link
            href="/merchant/login"
            className="text-sm font-bold text-codiq-accent hover:underline max-sm:hidden"
          >
            {t("plans.haveAccount")}
          </Link>
          <Link href="/signup" className={buttonLook({ size: "sm" })}>
            {t("landing.create")}
          </Link>
        </div>
      </SignupBar>
      <main className="mx-auto max-w-6xl space-y-6 p-4 py-8 sm:p-6">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-bold">{t("plans.title")}</h1>
          <p className="text-sm leading-7 text-codiq-text-secondary">
            {offerText(offer, "trial", "commission")}
          </p>
        </div>
        <PlansForSale offer={offer} state={state} onRetry={() => void load()} />
        {plans.length > 1 ? (
          <PlanTable
            plans={plans}
            marked={plans.find((plan) => plan.isRecommended)?.code}
            className="max-md:hidden"
          />
        ) : null}
        <p className="text-center text-sm leading-7 text-codiq-text-secondary">
          {t("plans.codes.after")}
        </p>
        <p className="text-center text-xs leading-7 text-codiq-text-muted">{t("plans.foot")}</p>
      </main>
    </div>
  );
}
