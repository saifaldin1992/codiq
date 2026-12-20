/**
 * Ideas study ل-13 — what the store's plan opens. The six switches (ق-342) mirror the server's
 * PLAN_SWITCH_CODES; a screen whose switch is shut shows its feature greyed with «ترقية».
 */
import { useEffect, useState } from "react";
import { dashboardApi } from "@/lib/dashboard-api";

export const PLAN_SWITCHES = [
  "custom_domain",
  "custom_roles",
  "bundles",
  "integrations",
  "api_keys",
  "webhooks",
] as const;
export type PlanSwitch = (typeof PLAN_SWITCHES)[number];
type PlanSwitches = { planName: string; switches: Record<PlanSwitch, boolean> };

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
