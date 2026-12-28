/**
 * ق-559 — over every screen of the dashboard while his plan has less room than he has: what goes
 * and the day it does, and what is put away already. The mail says the same (plan-fit-message.ts).
 */
import "@/i18n/for-plans"; // first: its words
import { fitWords, type FitCounts } from "@shared/plans/fit";
import { planTitle } from "@shared/plans/plan-name";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { day, num } from "@/lib/locale";
import { useStorePage } from "@/lib/may";

export type PlanFit = {
  planName: string;
  goes: (FitCounts & { on: string }) | null;
  hidden: FitCounts | null;
};

export function PlanFitNotice({ fit, storeSlug }: { fit: PlanFit; storeSlug: string }) {
  const [, navigate] = useLocation();
  const plansPage = useStorePage(storeSlug)("settings/subscription");
  const plan = planTitle(fit.planName);
  const { goes, hidden } = fit;
  return (
    <Notice tone="warning" testId="plan-fit">
      <span className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1 basis-60 leading-6">
          {goes ? (
            <span className="block">
              {t("plans.fitGoes", { plan, day: day(goes.on), what: fitWords(goes, num) })}
            </span>
          ) : null}
          {hidden ? (
            <span className="block">
              {t("plans.fitHidden", { plan, what: fitWords(hidden, num) })}
            </span>
          ) : null}
          <span className="block">{t(goes ? "plans.fitArrange" : "plans.fitKept")}</span>
        </span>
        <Button size="sm" onClick={() => navigate(plansPage)}>
          {t("plans.stoppingCompare")}
        </Button>
      </span>
    </Notice>
  );
}
