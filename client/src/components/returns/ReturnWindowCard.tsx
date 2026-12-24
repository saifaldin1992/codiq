/**
 * Decision ق-315 (س-8) — how many days after delivery a shopper may ask for a return: 7 unless
 * the merchant says otherwise, never past the 15 days in which a sale can still be reversed
 * automatically. Read with `orders.view`, saved with `settings.manage` (modules/return-policy).
 */
import { useState } from "react";
import { t } from "@/i18n";
import { PanelNotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { dashboardApi } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Policy = { windowDays: number; maxWindowDays: number };

function useReturnWindow(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/settings/returns`;
  const { view: policy, setView: setPolicy, reload, unread } = usePanelRead<Policy>(url, "returns");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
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
  return { policy, setPolicy, reload, unread, busy, failure, save };
}

export function ReturnWindowCard({ storeSlug }: { storeSlug: string }) {
  const { policy, setPolicy, reload, unread, busy, failure, save } = useReturnWindow(storeSlug);
  if (!policy)
    return <PanelNotRead of={t("returns.window.title")} why={unread} onRetry={reload} />;
  return (
    <Card as="section" look="sm" data-testid="return-window-card">
      <h2 className="text-sm font-bold text-codiq-text">{t("returns.window.title")}</h2>
      <p className="mb-3 text-xs leading-6 text-codiq-text-muted">
        {t("returns.window.body", { max: num(policy.maxWindowDays) })}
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
          <TextField
            type="number"
            min={1}
            max={policy.maxWindowDays}
            required
            data-testid="return-window-days"
            value={policy.windowDays}
            onChange={(event) => setPolicy({ ...policy, windowDays: Number(event.target.value) })}
            className="w-28"
          />
        </label>
        <Button
          size="sm"
          type="submit"
          disabled={busy}
          data-testid="return-window-save"
        >
          {t("returns.window.save")}
        </Button>
      </form>
      <Notice tone="danger" size="sm" className="mt-2">{failure}</Notice>
    </Card>
  );
}
