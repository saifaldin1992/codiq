/** A signed-in merchant asks for another plan; the platform's owner decides (phase 16). */
import { useState } from "react";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";

export function usePlanRequest() {
  const [busy, setBusy] = useState(false);
  // ق-285: a refusal stays under the button that was pressed, never a toast.
  const [failure, setFailure] = useState<{ plan: string; text: string } | null>(null);
  async function request(planCode: string) {
    setBusy(true);
    setFailure(null);
    try {
      const body = JSON.stringify({ planCode });
      await dashboardApi("/api/merchant/subscription/upgrade-request", { method: "POST", body });
      notifyDone(t("plans.asked"));
    } catch (error) {
      setFailure({ plan: planCode, text: failureText(error) });
    } finally {
      setBusy(false);
    }
  }
  return { busy, failure, request };
}
export type PlanRequest = ReturnType<typeof usePlanRequest>;
