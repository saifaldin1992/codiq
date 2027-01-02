/**
 * Ideas study ل-13 — a feature the store's plan does not open: it stays on the screen, greyed and
 * out of reach, under a line that names the plan that opens it and a «ترقية» that leads there. The
 * server refuses the write all the same (PLAN_FEATURE_LOCKED); this is the screen saying it first.
 */
import type { ReactNode } from "react";
import { Link } from "wouter";
import { Lock } from "lucide-react";
import { t } from "@/i18n";
import { useIsEmployee, useStorePage } from "@/lib/may";
import { usePlanSwitches, type PlanSwitch, type PlanSwitches } from "@/lib/plan-switches";
import { buttonLook } from "@/components/ui/button";
import { planTitle } from "@shared/plans/plan-name";

type Gate = {
  storeSlug: string | undefined;
  feature: PlanSwitch;
  children: ReactNode;
  /**
   * ق-342: a key or a webhook the merchant already has must stay revocable on a plan that no
   * longer opens it — the screen keeps working under the line; the server refuses making new ones.
   */
  keepRemoval?: boolean;
};

export function PlanGate(props: Gate) {
  return <PlanGateOf {...props} view={usePlanSwitches(props.storeSlug)} />;
}

/** The same, for a screen that has read the plan already: it holds more than one feature. */
export function PlanGateOf({
  storeSlug,
  feature,
  children,
  keepRemoval = false,
  view,
}: Gate & { view: PlanSwitches | null }) {
  const employee = useIsEmployee();
  const storePage = useStorePage(storeSlug ?? "");
  if (!view || view.switches[feature]) return <>{children}</>;
  const opener = view.openedBy[feature];
  return (
    <div data-testid={`plan-gate-${feature}`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-codiq-border bg-codiq-surface-sunken px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-bold text-codiq-text">
          <Lock className="h-4 w-4 text-codiq-text-muted" aria-hidden />
          {t(opener ? "planGate.openedBy" : "planGate.locked", {
            feature: t(`planGate.feature.${feature}`),
            plan: planTitle(opener ?? view.planName),
          })}
        </p>
        {employee || !storeSlug ? null : (
          <Link
            href={storePage("settings/subscription")}
            data-testid="plan-gate-upgrade"
            className={buttonLook({ size: "xs" })}
          >
            {t("planGate.upgrade")}
          </Link>
        )}
      </div>
      {keepRemoval ? (
        children
      ) : (
        <fieldset
          disabled
          aria-disabled
          className="pointer-events-none select-none opacity-50 grayscale"
        >
          {children}
        </fieldset>
      )}
    </div>
  );
}
