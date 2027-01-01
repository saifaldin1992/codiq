/**
 * ق-501 — what a new merchant starts with, read from the published plans and said once: the free
 * month, the plan after it with its numbers, and the commission. The home page, its questions and
 * the sign-up page all show these lines, so none can say a number the plans do not.
 */
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { optional } from "@/lib/net";
import { isUnlimited } from "@shared/plans/limits";
import { planTitle } from "@shared/plans/plan-name";
import { type CountedNoun, countedNoun } from "@shared/text/counted-noun";

export type PublicPlan = {
  code: string;
  name: string;
  monthlyPriceIqd: number;
  commissionPercent: number;
  /** The owner's «توصية المنصة» pick — server-enforced to at most one plan. */
  isRecommended: boolean;
  /** The plan `subscribeMerchantToDefaultPlan` really assigns at registration. */
  isDefault: boolean;
  limits: Record<string, number>;
  /** ل-13: the features the plan opens (bundles, custom roles…); absent on an old answer. */
  switches?: Record<string, boolean>;
  /** ق-288: twelve months at the plan's annual rate (some months free). */
  annualPriceIqd: number;
  /** How many of those twelve months the owner gives away. */
  annualMonthsFree: number;
  /** ق-558: its price and numbers are agreed with the merchant; what is written is the least. */
  byAgreement?: boolean;
};

/** Three real states — «failed» is what the swallowed `.catch()` used to hide. */
export type LoadState = "loading" | "ready" | "failed";

export type Offer = {
  plans: PublicPlan[];
  /** The plan of the free month; null while none is given. */
  trial: { planCode: string; planName: string } | null;
};
/** `lead` is the part worth reading first. */
export type OfferFact = { key: string; lead?: string; rest: string };

const NOTHING: Offer = { plans: [], trial: null };

/** The plans as they are published now, and whether they came. */
export function useOffer() {
  const [offer, setOffer] = useState<Offer>(NOTHING);
  const [state, setState] = useState<LoadState>("loading");
  const load = useCallback(async () => {
    setState("loading");
    const answer = await optional<Partial<Offer>>("/api/public/plans");
    setOffer({ plans: answer?.plans ?? [], trial: answer?.trial ?? null });
    setState(answer?.plans ? "ready" : "failed");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { offer, state, load };
}

/** «٦ منتجات»: a count with its noun, in the page's digits. */
export function counted(count: number, forms: CountedNoun) {
  const { number, noun } = countedNoun(count, forms, num);
  return number ? `${number} ${noun}` : noun;
}

export const countedOrders = (count: number) =>
  isUnlimited(count)
    ? t("offer.order.unlimited")
    : counted(count, {
        one: t("offer.order.one"),
        two: t("offer.order.two"),
        few: t("offer.order.few"),
        many: t("offer.order.many"),
      });

export const countedProducts = (count: number) =>
  isUnlimited(count)
    ? t("offer.product.unlimited")
    : counted(count, {
        one: t("offer.product.one"),
        two: t("offer.product.two"),
        few: t("offer.product.few"),
        many: t("offer.product.many"),
      });

/** «الباقة المجانية: ٦ منتجات و٩ طلبات» — the default plan's own numbers. */
function defaultPlanLine({ plans, trial }: Offer): OfferFact | null {
  const plan = plans.find((one) => one.isDefault);
  if (!plan) return null;
  const params = {
    plan: planTitle(plan.name),
    products: countedProducts(plan.limits.max_products ?? 0),
    orders: countedOrders(plan.limits.max_monthly_orders ?? 0),
  };
  return { key: "after", rest: trial ? t("offer.after", params) : t("offer.start", params) };
}

/** The lines to show, in order; one that is not true of today's plans is left out. */
export function offerFacts(offer: Offer): OfferFact[] {
  const facts: OfferFact[] = [];
  if (offer.trial)
    facts.push({
      key: "trial",
      lead: t("offer.trial.lead"),
      rest: t("offer.trial.rest", { plan: planTitle(offer.trial.planName) }),
    });
  const after = defaultPlanLine(offer);
  if (after) facts.push(after);
  if (offer.plans.length > 0 && offer.plans.every((plan) => plan.commissionPercent === 0))
    facts.push({
      key: "commission",
      lead: t("offer.commission.lead"),
      rest: t("offer.commission.rest"),
    });
  return facts;
}

/** The same lines as one text, for a sentence that holds them. */
export const offerText = (offer: Offer, ...keys: string[]) =>
  offerFacts(offer)
    .filter((fact) => keys.includes(fact.key))
    .map((fact) => (fact.lead ? `${fact.lead} ${fact.rest}` : fact.rest))
    .join(" ");
