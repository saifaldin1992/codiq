/**
 * Decision ق-315 (س-8) — how many days after delivery a shopper may ask for a return: 7 unless
 * the merchant says otherwise, never past the 15 days in which a sale can still be reversed
 * automatically. Read with `orders.view`, saved with `settings.manage` (modules/return-policy).
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { Notice } from "@/components/ui/notice";

type Policy = { windowDays: number; maxWindowDays: number };
const SAVE =
  "rounded-xl bg-codiq-accent px-4 py-2 text-sm font-bold text-codiq-on-fill disabled:opacity-60";

function useReturnWindow(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/settings/returns`;
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    dashboardApi<{ returns: Policy }>(url)
      .then((answer) => setPolicy(answer.returns))
      .catch(() => setPolicy(null));
  }, [url]);
  async function save(windowDays: number) {
    setBusy(true);
    setFailure(null);
    try {
      const answer = await dashboardApi<{ returns: Policy }>(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ windowDays }),
      });
      setPolicy(answer.returns);
      notifyDone(t("returns.window.saved"));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("returns.window.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { policy, setPolicy, busy, failure, save };
}

export function ReturnWindowCard({ storeSlug }: { storeSlug: string }) {
  const { policy, setPolicy, busy, failure, save } = useReturnWindow(storeSlug);
  if (!policy) return null;
  return (
    <section
      data-testid="return-window-card"
      className="rounded-2xl border border-codiq-border bg-codiq-surface px-4 py-3 shadow-sm"
    >
      <h2 className="text-sm font-bold text-codiq-text">{t("returns.window.title")}</h2>
      <p className="mb-3 text-xs leading-6 text-codiq-text-muted">
        {t("returns.window.body", { max: policy.maxWindowDays })}
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(policy.windowDays);
        }}
      >
        <label className="grid gap-1 text-xs font-bold text-codiq-text">
          {t("returns.window.days")}
          <input
            type="number"
            min={1}
            max={policy.maxWindowDays}
            required
            data-testid="return-window-days"
            value={policy.windowDays}
            onChange={(event) => setPolicy({ ...policy, windowDays: Number(event.target.value) })}
            className="w-28 rounded-xl border border-codiq-border-strong bg-codiq-canvas px-3 py-2"
          />
        </label>
        <button type="submit" disabled={busy} data-testid="return-window-save" className={SAVE}>
          {t("returns.window.save")}
        </button>
      </form>
      {failure ? (
        <Notice tone="danger" size="sm" className="mt-2">{failure}</Notice>
      ) : null}
    </section>
  );
}
