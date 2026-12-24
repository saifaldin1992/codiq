/**
 * ق-496 — an act that reaches every merchant, or a whole segment of them, asks first and says how
 * many. The count is the server's own audience (`/platform/reach`); when it can't be read the act
 * isn't done, and the caller shows why.
 */
import "@/i18n/for-platform-acts"; // first: its words
import { t } from "@/i18n";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { dashboardApi } from "@/lib/dashboard-api";

type Audience = {
  plan?: string;
  governorate?: string;
  /** Out of a hundred, for an act that reaches a share of them. */
  share?: number;
};

export async function askReach(message: string, yes: string, audience: Audience = {}) {
  const { share, ...segment } = audience;
  const query = new URLSearchParams(Object.entries(segment).filter(([, value]) => value));
  const { reach } = await dashboardApi<{ reach: { merchants: number } }>(
    `/api/platform/reach?${query}`
  );
  const detail =
    share === undefined
      ? t("reach.count", { n: reach.merchants })
      : t("reach.about", { n: Math.round((reach.merchants * share) / 100) });
  return askConfirm(message, { confirmLabel: yes, detail, destructive: true });
}
