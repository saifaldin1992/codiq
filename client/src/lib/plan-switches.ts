/**
 * Ideas study ل-13 — what the store's plan opens. The switches (ق-342) are the server's
 * own (shared/plans/switches.ts, ق-364); a screen whose switch is shut shows its feature
 * greyed with «ترقية».
 */
import { useEffect, useState } from "react";
import { dashboardApi } from "@/lib/dashboard-api";
import { PLAN_SWITCH_CODES, type PlanSwitchCode } from "@shared/plans/switches";

export { PLAN_SWITCH_CODES as PLAN_SWITCHES, type PlanSwitchCode as PlanSwitch };
export type PlanSwitches = {
  planName: string;
  switches: Record<PlanSwitchCode, boolean>;
  /** ق-293: the smallest plan on sale that opens a shut one; null while none does. */
  openedBy: Partial<Record<PlanSwitchCode, string | null>>;
};

/** null while it loads, or when it could not be read — the screen then stays as it was. */
export function usePlanSwitches(storeSlug: string | undefined) {
  const [view, setView] = useState<PlanSwitches | null>(null);
  useEffect(() => {
    if (!storeSlug) return;
    let live = true;
    dashboardApi<PlanSwitches>(
      `/api/merchant/stores/${encodeURIComponent(storeSlug)}/plan-switches`
    )
      .then((answer) => live && setView(answer))
      .catch(() => live && setView(null));
    return () => {
      live = false;
    };
  }, [storeSlug]);
  return view;
}
