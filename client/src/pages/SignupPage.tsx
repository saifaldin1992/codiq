/**
 * ق-501 — «أنشئ متجرك»: what he starts with, and six boxes. An approved merchant goes straight on
 * to his store; one who waits for the owner's decision is told so here.
 */
import "@/i18n/for-signup"; // first: its words
import { useState } from "react";
import { Link, useSearch } from "wouter";
import { X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useDemoMode } from "@/components/DemoBanner";
import { OfferFacts } from "@/components/signup/OfferFacts";
import { SignupBar } from "@/components/signup/SignupBar";
import { SignupForm } from "@/components/signup/SignupForm";
import { planToAsk, useSignup } from "@/components/signup/use-signup";
import { Badge } from "@/components/ui/badge";
import { Button, buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { type OfferFact, offerFacts, useOffer } from "@/lib/offer";
import { cn } from "@/lib/utils";

function HaveAccount({ className }: { className?: string }) {
  return (
    <Link
      href="/merchant/login"
      className={cn("text-sm font-bold text-codiq-accent hover:underline", className)}
    >
      {t("signup.haveAccount")}
    </Link>
  );
}

/** The blue side of a wide screen: the same lines the phone shows in a card. */
function BrandSide({ facts }: { facts: OfferFact[] }) {
  return (
    <aside className="hidden flex-col justify-center gap-10 bg-codiq-accent p-8 text-codiq-on-fill lg:flex">
      <Link href="/" className="w-fit">
        <BrandLogo onDark className="h-12" />
      </Link>
      <p className="font-display text-4xl font-bold leading-[1.4]">{t("signup.brandLine")}</p>
      <OfferFacts facts={facts} on="brand" />
    </aside>
  );
}

function ChosenPlan({ name, onClear }: { name: string; onClear: () => void }) {
  return (
    <Badge data-testid="selected-plan-chip" tone="accent" size="lg">
      {t("signup.plan.chosen", { name })}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={onClear}
        aria-label={t("signup.plan.clear")}
        className="-my-1 -ms-1 size-6"
      >
        <X className="size-3.5" />
      </Button>
    </Badge>
  );
}

function Waiting({ slug }: { slug: string }) {
  const [before, after] = t("signup.pending.body").split("{slug}");
  return (
    <Card data-testid="signup-pending">
      <h2 className="text-xl font-bold text-codiq-text">{t("signup.pending.title")}</h2>
      <p className="mt-2 text-sm leading-7 text-codiq-text-secondary">
        {before}
        <bdi dir="ltr" className="font-bold">
          {slug}
        </bdi>
        {after}
      </p>
    </Card>
  );
}

/** The demo's data goes every night, so nobody is asked to fill six boxes there (P27-7). */
function DemoClosed() {
  return (
    <Card data-testid="signup-demo-disabled">
      <h2 className="text-xl font-bold text-codiq-text">{t("signup.demo.title")}</h2>
      <p className="mt-2 text-sm leading-7 text-codiq-text-secondary">{t("signup.demo.body")}</p>
      <Link href="/demo" className={buttonLook({ variant: "secondary", className: "mt-4" })}>
        {t("signup.demo.look")}
      </Link>
    </Card>
  );
}

export default function SignupPage() {
  const { offer } = useOffer();
  const [code, setCode] = useState(new URLSearchParams(useSearch()).get("plan"));
  const plan = planToAsk(offer, code);
  const signup = useSignup(plan?.code ?? null);
  const demo = useDemoMode();
  const facts = offerFacts(offer);
  const open = demo !== true && !signup.waiting;
  return (
    <div className="grid min-h-screen bg-codiq-canvas lg:grid-cols-2">
      <BrandSide facts={facts} />
      <div>
        <div className="lg:hidden">
          <SignupBar>
            <HaveAccount />
          </SignupBar>
        </div>
        <main className="mx-auto w-full max-w-xl space-y-4 p-4 sm:p-6 lg:pt-16">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-codiq-text">{t("signup.title")}</h1>
            <HaveAccount className="max-lg:hidden" />
          </div>
          {open && facts.length > 0 ? (
            <Card look="sm" className="py-4 text-codiq-text lg:hidden">
              <OfferFacts facts={facts} on="card" />
            </Card>
          ) : null}
          {plan && open ? <ChosenPlan name={plan.name} onClear={() => setCode(null)} /> : null}
          {demo === true ? <DemoClosed /> : null}
          {signup.waiting ? <Waiting slug={signup.waiting} /> : null}
          {open ? <SignupForm signup={signup} /> : null}
        </main>
      </div>
    </div>
  );
}
