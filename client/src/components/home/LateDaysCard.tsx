/**
 * Ideas study ج-3 (owner decision 2026-12-14) — how many days an order may stay open before the
 * home page counts it as late: 3 in Baghdad and 5 elsewhere unless the merchant says otherwise.
 * Read with `orders.view`, saved with `settings.manage` (modules/merchant-indicators).
 */
import { useState } from "react";
import { t } from "@/i18n";
import { PanelNotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Days = { baghdadDays: number; otherDays: number };

const FIELDS: Array<{ key: keyof Days; label: "lateDays.baghdad" | "lateDays.other" }> = [
  { key: "baghdadDays", label: "lateDays.baghdad" },
  { key: "otherDays", label: "lateDays.other" },
];

function useLateDays(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/settings/late-orders`;
  const { view: days, setView: setDays, reload, unread } = usePanelRead<Days>(url, "lateOrders");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function save(current: Days) {
    setBusy(true);
    setFailure(null);
    try {
      const answer = await dashboardApi<{ lateOrders: Days }>(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(current),
      });
      setDays(answer.lateOrders);
      notifyDone(t("lateDays.saved"));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("lateDays.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { days, setDays, reload, unread, busy, failure, save };
}

export function LateDaysCard({ storeSlug }: { storeSlug: string }) {
  const { days, setDays, reload, unread, busy, failure, save } = useLateDays(storeSlug);
  if (!days) return <PanelNotRead of={t("lateDays.title")} why={unread} onRetry={reload} />;
  return (
    <Card as="section" look="xl" data-testid="late-days-card" className="mt-6">
      <h2 className="mb-1 text-xl font-bold text-codiq-text">{t("lateDays.title")}</h2>
      <p className="mb-5 text-sm leading-6 text-codiq-text-muted">{t("lateDays.body")}</p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(days);
        }}
      >
        {FIELDS.map(({ key, label }) => (
          <label key={key} className="grid gap-1 text-sm font-bold text-codiq-text">
            {t(label)}
            <TextField
              type="number"
              min={1}
              max={60}
              required
              data-testid={`late-days-${key}`}
              value={days[key]}
              onChange={(event) => setDays({ ...days, [key]: Number(event.target.value) })}
              className="w-32"
            />
          </label>
        ))}
        <Button size="sm" type="submit" disabled={busy}>
          {t("lateDays.save")}
        </Button>
      </form>
      <Notice tone="danger" className="mt-3">
        {failure}
      </Notice>
    </Card>
  );
}
