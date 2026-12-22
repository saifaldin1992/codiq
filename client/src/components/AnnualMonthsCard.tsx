/**
 * ق-288: per plan, how many of an annual subscription's twelve months are free.
 * Editing it changes the price of future annual payments only — no new plan version.
 */
import { useEffect, useState } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { t } from "@/i18n";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type PlanRow = { id: string; name: string; annualMonthsFree: number; isActive: boolean };

function MonthsRow({ plan }: { plan: PlanRow }) {
  const [months, setMonths] = useState(String(plan.annualMonthsFree));
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const value = Number(months.trim());
    if (!months.trim() || !Number.isInteger(value) || value < 0 || value > 11) {
      return setFailure(t("annualMonths.invalid"));
    }
    setBusy(true);
    try {
      await dashboardApi(`/api/platform/plans/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify({ annualMonthsFree: value }),
      });
      setFailure(null);
      notifyDone(t("annualMonths.saved", { plan: plan.name, months: value }));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("annualMonths.invalid"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-2" data-testid={`annual-months-${plan.id}`}>
      <span className="w-28 text-sm font-semibold text-codiq-text">{plan.name}</span>
      <Input
        aria-label={t("annualMonths.label", { plan: plan.name })}
        value={months}
        onChange={(event) => setMonths(event.target.value)}
        inputMode="numeric"
        className="w-20"
      />
      <Button disabled={busy} onClick={() => void save()} className="rounded-xl" size="sm">
        {t("annualMonths.save")}
      </Button>
      {failure ? (
        <span role="alert" className="text-xs font-semibold text-codiq-danger">
          {failure}
        </span>
      ) : null}
    </li>
  );
}

export function AnnualMonthsCard() {
  const [plans, setPlans] = useState<PlanRow[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    dashboardApi<{ plans: PlanRow[] }>("/api/platform/plans")
      .then((result) => setPlans(result.plans.filter((plan) => plan.isActive)))
      .catch(() => setFailure(t("annualMonths.loadFailed")));
  }, []);

  return (
    <Card as="section" look="lg soft" data-testid="annual-months-card" className="max-w-[1030px]">
      <h3 className="flex items-center gap-2 text-sm font-bold text-codiq-text">
        <CalendarRange className="h-4 w-4 text-codiq-accent" /> {t("annualMonths.title")}
      </h3>
      <p className="mt-1 text-xs leading-6 text-codiq-text-secondary">{t("annualMonths.hint")}</p>
      {failure ? (
        <Notice tone="danger" size="sm" className="mt-2">{failure}</Notice>
      ) : null}
      <ul className="mt-3 space-y-2">
        {(plans ?? []).map((plan) => (
          <MonthsRow key={plan.id} plan={plan} />
        ))}
      </ul>
    </Card>
  );
}
