/**
 * Ideas study ع-1 (decision ق-287) — the delivery stages this store uses, from one fixed list:
 * «تمّ التجهيز», «في المخزن», «مع المندوب», «مؤجّل»… A stage switched off is not offered
 * on the order page and cannot be set; the order statuses — and the money behind them — stay as
 * they are (modules/delivery-stages).
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { Notice } from "@/components/ui/notice";

type Stage = { code: string; label: string; enabled: boolean };

function useDeliveryStages(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/settings/delivery-stages`;
  const [stages, setStages] = useState<Stage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    dashboardApi<{ stages: Stage[] }>(url)
      .then((answer) => setStages(answer.stages))
      .catch(() => setStages(null));
  }, [url]);
  async function toggle(code: string) {
    if (!stages) return;
    const next = stages.map((stage) =>
      stage.code === code ? { ...stage, enabled: !stage.enabled } : stage
    );
    setBusy(true);
    setFailure(null);
    try {
      const answer = await dashboardApi<{ stages: Stage[] }>(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          hidden: next.filter((stage) => !stage.enabled).map((stage) => stage.code),
        }),
      });
      setStages(answer.stages);
      notifyDone(t("stages.saved"));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("stages.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { stages, busy, failure, toggle };
}

export function DeliveryStagesCard({ storeSlug }: { storeSlug: string }) {
  const { stages, busy, failure, toggle } = useDeliveryStages(storeSlug);
  if (!stages) return null;
  return (
    <section
      data-testid="delivery-stages-card"
      className="mt-6 rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9"
    >
      <h2 className="mb-1 text-xl font-bold text-codiq-text">{t("stages.title")}</h2>
      <p className="mb-5 text-sm leading-6 text-codiq-text-muted">{t("stages.body")}</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {stages.map((stage) => (
          <label
            key={stage.code}
            className="flex items-center gap-3 rounded-2xl border border-codiq-border bg-codiq-canvas px-4 py-3 text-sm font-bold text-codiq-text"
          >
            <input
              type="checkbox"
              data-testid={`delivery-stage-${stage.code}`}
              checked={stage.enabled}
              disabled={busy}
              onChange={() => void toggle(stage.code)}
              className="h-4 w-4 accent-codiq-accent"
            />
            {stage.label}
          </label>
        ))}
      </div>
      {failure ? (
        <Notice tone="danger" className="mt-3">{failure}</Notice>
      ) : null}
    </section>
  );
}
