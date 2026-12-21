/**
 * The landing page — pricing. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { useState } from "react";
import { Reveal } from "@/components/landing/Reveal";
import {
  LoaderCircle,
  TriangleAlert,
  RotateCcw,
  BadgeCheck,
  Check,
  Minus,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type PublicPlan,
  type LoadState,
  type BillingCycle,
  money,
  percent,
  PERCENT_SIGN,
  LIMIT_LABELS,
  countedNoun,
  freeMonthsLabel,
} from "./content";

/** Live pricing. Every testid and the session-aware CTA behaviour are unchanged. */
export function PricingSection({
  plans,
  plansState,
  onRetryPlans,
  merchantSession,
  ctaBusy,
  ctaFailure,
  onChoose,
  onUpgrade,
}: {
  plans: PublicPlan[];
  plansState: LoadState;
  onRetryPlans: () => void;
  merchantSession: { planCode: string } | null;
  ctaBusy: boolean;
  /** ق-285: an upgrade refused stays here, under that plan's button — never a toast. */
  ctaFailure: { plan: string; text: string } | null;
  onChoose: (plan: PublicPlan) => void;
  onUpgrade: (plan: PublicPlan) => void;
}) {
  // «سنوي» lights up only once the API publishes a real annual figure (ق-288).
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const annualAvailable = plans.some((plan) => plan.annualPriceIqd > 0);
  const maxFree = Math.max(0, ...plans.map((plan) => plan.annualMonthsFree));

  return (
    <section id="pricing" className="mx-auto max-w-6xl px-5 pt-24 lg:pt-32">
      <Reveal className="text-center">
        <h2 className="text-[1.8rem] font-bold tracking-[-0.03em] text-codiq-text sm:text-[2.5rem]">
          خطط واضحة. بلا مفاجآت.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-8 text-codiq-text-secondary">
          تبدأ مجاناً وترقّي حين تنمو مبيعاتك. بلا عمولة على طلبات متجرك، والحدود تُفرض بعدالة على
          الخادم.
        </p>
      </Reveal>

      <Reveal delay={80} className="mt-8 flex justify-center">
        <div className="cq-billing inline-flex items-center gap-1 rounded-full border border-codiq-border-strong bg-codiq-surface p-1.5 shadow-[0_8px_24px_rgba(31,55,98,0.05)]">
          <button
            type="button"
            aria-pressed={billing === "monthly"}
            onClick={() => setBilling("monthly")}
            className="cq-billing__option rounded-full px-5 py-2 text-[13px] font-bold"
          >
            شهري
          </button>
          <button
            type="button"
            aria-pressed={billing === "annual"}
            disabled={!annualAvailable}
            onClick={() => annualAvailable && setBilling("annual")}
            className="cq-billing__option flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-bold disabled:cursor-not-allowed"
          >
            سنوي
            {!annualAvailable || maxFree > 0 ? (
              <span className="rounded-full bg-codiq-neutral-soft px-2 py-0.5 text-[10px] font-bold text-codiq-text-secondary">
                {annualAvailable ? freeMonthsLabel(maxFree) : "قريباً"}
              </span>
            ) : null}
          </button>
        </div>
      </Reveal>

      <div className="mt-10 grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-4">
        {plansState === "loading" ? (
          <p
            data-testid="plans-loading"
            className="text-center text-sm text-codiq-text-secondary col-span-full"
          >
            <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ تحميل الخطط…
          </p>
        ) : null}
        {/* An explicit, recoverable failure. Swallowing the rejection used to leave
            «جارٍ تحميل الخطط…» spinning forever whenever /api/public/plans was
            unreachable — the visitor was told nothing and given nothing to do. */}
        {plansState === "failed" ? (
          <div
            data-testid="plans-error"
            role="alert"
            className="mx-auto max-w-md rounded-[24px] border border-codiq-danger-border bg-codiq-danger-soft px-6 py-7 text-center col-span-full"
          >
            <TriangleAlert className="mx-auto h-8 w-8 text-codiq-danger" />
            <p className="mt-3 text-[15px] font-bold text-codiq-danger-hover">
              تعذّر تحميل خطط الأسعار
            </p>
            <p className="mt-2 text-[13px] leading-7 text-codiq-danger-on-soft">
              قد يكون الاتصال بالإنترنت منقطعاً أو الخادم مشغولاً. الأسعار تُقرأ مباشرة من المنصة،
              فلا نعرض لك أرقاماً مخزّنة قد تكون قديمة.
            </p>
            <Button
              data-testid="plans-retry"
              onClick={onRetryPlans}
              variant="outline"
              className="cq-cta--ghost mt-5 rounded-xl border-codiq-danger-border bg-codiq-surface font-bold text-codiq-danger hover:bg-codiq-danger-soft"
            >
              <RotateCcw className="ml-2 h-4 w-4" /> إعادة المحاولة
            </Button>
          </div>
        ) : null}
        {plansState === "ready" && plans.length === 0 ? (
          <p
            data-testid="plans-empty"
            className="text-center text-sm text-codiq-text-secondary col-span-full"
          >
            لا توجد خطط منشورة حالياً.
          </p>
        ) : null}
        {plans.map((plan, index) => {
          // The owner decides this from her own dashboard, one plan at a time —
          // it is NOT «الأكثر اختياراً» derived from array position. CODIQ has no
          // customers, so a popularity claim would contradict the proof band
          // above, which promises no invented merchant numbers.
          const recommended = plan.isRecommended;
          const annual = billing === "annual" && plan.annualPriceIqd > 0;
          return (
            <Reveal key={plan.code} delay={index * 110}>
              <div
                data-testid={`landing-plan-${plan.code}`}
                data-recommended={recommended ? "true" : "false"}
                className={`cq-plan cq-card flex h-full flex-col rounded-[26px] border bg-codiq-surface p-7 ${recommended ? "border-codiq-accent shadow-[0_26px_60px_rgba(30,111,219,0.16)] ring-4 ring-codiq-accent/10" : "border-codiq-neutral-soft shadow-[0_16px_44px_rgba(31,55,98,0.055)]"}`}
              >
                {recommended ? (
                  <p
                    data-testid={`landing-plan-recommended-${plan.code}`}
                    className="mb-3 inline-flex w-fit items-center gap-1.5 self-start rounded-full bg-codiq-accent px-3 py-1 text-[11px] font-bold text-codiq-on-fill"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" /> توصية المنصة
                  </p>
                ) : null}
                <p className="text-lg font-bold text-codiq-text">{plan.name}</p>

                <div className="cq-price mt-3" key={`${plan.code}-${billing}`}>
                  <p className="flex flex-wrap items-baseline gap-x-2 text-[2.35rem] font-bold leading-none tracking-[-0.035em] text-codiq-text">
                    {plan.monthlyPriceIqd === 0 ? (
                      "مجاناً"
                    ) : (
                      <>
                        <span dir="ltr" className="tabular-nums">
                          {money.format(annual ? plan.annualPriceIqd : plan.monthlyPriceIqd)}
                        </span>
                        <span className="text-[13px] font-semibold text-codiq-text-muted">
                          {annual ? "د.ع / سنوياً" : "د.ع / شهرياً"}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {/* ق-300: no commission on a store's own orders; the market's rate is
                    the owner's and applies only to orders placed through the market. */}
                <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-codiq-canvas px-3 py-1.5 text-xs font-bold text-codiq-text-secondary">
                  {plan.commissionPercent > 0 ? (
                    <>
                      عمولة{" "}
                      <span dir="ltr" className="tabular-nums">
                        {percent.format(plan.commissionPercent)}
                        {PERCENT_SIGN}
                      </span>{" "}
                      على الطلبات المكتملة
                    </>
                  ) : (
                    "بلا عمولة على طلبات متجرك"
                  )}
                </p>

                <ul className="mt-6 space-y-3 text-sm text-codiq-text-secondary">
                  {LIMIT_LABELS.map(([key, forms]) => {
                    // A dash — not a checkmark — whenever the live payload grants no
                    // such allowance, so the comparison stays honest either way.
                    const limit = plan.limits[key];
                    const included = typeof limit === "number" && limit > 0;
                    // Arabic tamyiz: «متجر واحد» / «متجرين» / «٣ متاجر» / «١١ متجرًا».
                    const counted = included ? countedNoun(limit, forms) : null;
                    return (
                      <li key={key} className="flex items-center gap-2.5">
                        <span
                          className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${included ? "bg-codiq-accent-soft text-codiq-accent-on-soft" : "bg-codiq-neutral-soft text-codiq-text-muted"}`}
                        >
                          {included ? (
                            <Check size={12} strokeWidth={3} />
                          ) : (
                            <Minus size={12} strokeWidth={3} />
                          )}
                        </span>
                        {counted ? (
                          <span>
                            حتى
                            {counted.number ? (
                              <>
                                {" "}
                                <span dir="ltr" className="font-semibold tabular-nums">
                                  {counted.number}
                                </span>
                              </>
                            ) : null}{" "}
                            {counted.noun}
                          </span>
                        ) : (
                          <span className="text-codiq-text-muted">{forms.one} — غير مشمول</span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-auto pt-7">
                  {merchantSession ? (
                    merchantSession.planCode === plan.code ? (
                      <Button
                        data-testid={`plan-cta-${plan.code}`}
                        disabled
                        variant="outline"
                        className="w-full rounded-xl border-codiq-border-strong text-codiq-text-muted disabled:opacity-100"
                      >
                        خطتك الحالية
                      </Button>
                    ) : (
                      <Button
                        data-testid={`plan-cta-${plan.code}`}
                        disabled={ctaBusy}
                        onClick={() => onUpgrade(plan)}
                        className="cq-cta w-full rounded-xl bg-codiq-accent py-5 font-bold text-codiq-on-fill hover:bg-codiq-accent-hover"
                      >
                        الترقية إلى هذه الخطة
                      </Button>
                    )
                  ) : (
                    <Button
                      data-testid={`plan-cta-${plan.code}`}
                      onClick={() => onChoose(plan)}
                      variant={recommended ? "default" : "outline"}
                      className={
                        recommended
                          ? "cq-cta w-full rounded-xl bg-codiq-accent py-5 font-bold text-codiq-on-fill hover:bg-codiq-accent-hover"
                          : "cq-cta--ghost w-full rounded-xl border-codiq-border-strong bg-codiq-surface py-5 font-bold text-codiq-accent hover:bg-codiq-surface-sunken"
                      }
                    >
                      ابدأ بهذه الخطة <ArrowLeft className="mr-2 h-4 w-4" />
                    </Button>
                  )}
                  {merchantSession && ctaFailure?.plan === plan.code ? (
                    <p role="alert" className="mt-2 text-xs font-bold text-codiq-danger">
                      {ctaFailure.text}
                    </p>
                  ) : null}
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
      <Reveal delay={120}>
        <p className="mt-6 text-center text-xs leading-7 text-codiq-text-muted">
          الأسعار والحدود تُقرأ مباشرة من خطط المنصة لحظة فتح الصفحة، وتُفرض على الخادم لا على
          الواجهة.
        </p>
      </Reveal>
    </section>
  );
}
