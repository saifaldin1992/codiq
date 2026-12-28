/**
 * ق-501 — «متجرك جاهز»: he is already inside. Three questions he may skip, then his dashboard.
 */
import "@/i18n/for-signup"; // first: its words
import { useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { Check } from "lucide-react";
import { NO_ANSWERS, Questions } from "@/components/signup/Questions";
import { SignupBar } from "@/components/signup/SignupBar";
import { Button, buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { useOffer } from "@/lib/offer";
import { planTitle } from "@shared/plans/plan-name";

/** What became of the plan he chose on the home page. */
function PlanAsked() {
  const asked = new URLSearchParams(useSearch());
  const { offer } = useOffer();
  const plan = offer.plans.find((one) => one.code === asked.get("plan"))?.name;
  if (!plan) return null;
  const arrived = asked.get("asked") === "true";
  return (
    <Notice tone={arrived ? "success" : "warning"} testId="signup-plan-asked">
      {t(arrived ? "signup.ready.planAsked" : "signup.ready.planFailed", { plan: planTitle(plan) })}
    </Notice>
  );
}

function Welcome() {
  return (
    <div className="text-center" data-testid="signup-success">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-codiq-success text-codiq-on-fill">
        <Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-2xl font-bold text-codiq-text">{t("signup.ready.title")}</h1>
      <p className="mt-2 text-sm leading-7 text-codiq-text-secondary">{t("signup.ready.body")}</p>
    </div>
  );
}

export default function SignupReadyPage() {
  const slug = encodeURIComponent(useParams<{ storeSlug: string }>().storeSlug);
  const [, navigate] = useLocation();
  const [answers, setAnswers] = useState(NO_ANSWERS);
  const [failed, setFailed] = useState(false);
  const { busy, act } = useAct(() => setFailed(true));
  const dashboard = `/merchant/stores/${slug}/dashboard`;

  async function enter() {
    setFailed(false);
    const saved = await act(() =>
      dashboardApi(`/api/merchant/stores/${slug}/signup-answers`, {
        method: "PUT",
        body: JSON.stringify(answers),
      })
    );
    if (saved) navigate(dashboard);
  }

  return (
    <div className="min-h-screen bg-codiq-canvas">
      <SignupBar />
      <main className="mx-auto w-full max-w-md space-y-5 p-4 py-8">
        <Welcome />
        <PlanAsked />
        <Card>
          <Questions answers={answers} onAnswer={setAnswers} />
        </Card>
        <Notice tone="danger" testId="signup-ready-error">
          {failed ? t("signup.ready.failed") : null}
        </Notice>
        <div className="space-y-2 text-center">
          <Button
            size="lg"
            className="w-full"
            data-testid="signup-enter"
            disabled={busy}
            onClick={() => void enter()}
          >
            {t("signup.ready.enter")}
          </Button>
          <Link
            href={dashboard}
            data-testid="signup-skip"
            className={buttonLook({ variant: "ghost", className: "w-full text-codiq-accent" })}
          >
            {t("signup.ready.skip")}
          </Link>
        </div>
      </main>
    </div>
  );
}
