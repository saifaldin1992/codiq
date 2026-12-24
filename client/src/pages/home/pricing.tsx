/** The landing page's prices: the cards of «أسعار الباقات», and the way to everything in them. */
import "@/i18n/for-plans"; // first: its words
import { Link } from "wouter";
import { PlansForSale } from "@/components/plans/PlansForSale";
import { Reveal } from "@/components/landing/Reveal";
import { buttonLook } from "@/components/ui/button";
import { t } from "@/i18n";
import { type LoadState, type Offer, offerText } from "@/lib/offer";

export function PricingSection(props: { offer: Offer; state: LoadState; onRetry: () => void }) {
  return (
    <>
      <Reveal className="mb-8 text-center">
        <h2 className="text-[1.8rem] font-bold text-codiq-text sm:text-[2.5rem]">
          {t("plans.home.title")}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-8 text-codiq-text-secondary">
          {offerText(props.offer, "trial", "commission")}
        </p>
      </Reveal>
      <PlansForSale {...props} />
      <div className="mt-6 text-center">
        <Link href="/pricing" className={buttonLook({ variant: "ghost" })}>
          {t("plans.home.all")}
        </Link>
      </div>
    </>
  );
}
