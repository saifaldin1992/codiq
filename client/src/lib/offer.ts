/**
 * ق-501 — what a new merchant starts with, read from the published plans and said once: the free
 * month, the plan after it with its numbers, and the commission. The home page, its questions and
 * the sign-up page all show these lines, so none can say a number the plans do not.
 */
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { optional } from "@/lib/net";
import { countedNoun, LIMIT_LABELS, type LoadState, type PublicPlan } from "@/pages/home/content";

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

function counted(count: number, forms: Parameters<typeof countedNoun>[1]) {
  const { number, noun } = countedNoun(count, forms);
  return number ? `${number} ${noun}` : noun;
}

const orderForms = () => ({
  one: t("offer.order.one"),
  two: t("offer.order.two"),
  few: t("offer.order.few"),
  many: t("offer.order.many"),
});

/** «المجانية: ٦ منتجات و٩ طلبات» — the default plan's own numbers. */
function defaultPlanLine({ plans, trial }: Offer): OfferFact | null {
  const plan = plans.find((one) => one.isDefault);
  const forms = LIMIT_LABELS.find(([key]) => key === "max_products");
  if (!plan || !forms) return null;
  const params = {
    plan: plan.name,
    products: counted(plan.limits.max_products ?? 0, forms[1]),
    orders: counted(plan.limits.max_monthly_orders ?? 0, orderForms()),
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
      rest: t("offer.trial.rest", { plan: offer.trial.planName }),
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
