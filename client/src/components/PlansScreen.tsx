/**
 * The owner's plans screen: the plans themselves, then the market's commission (ق-300) —
 * the one rate a merchant still pays, and only on the orders the market brought.
 */
import { useEffect, useState } from "react";
import { Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlansManager } from "@/components/PlansManager";
import { AnnualMonthsCard } from "@/components/AnnualMonthsCard";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { t } from "@/i18n";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

const WIDE = "max-w-[1030px]";

const URL = "/api/platform/market/commission";

/** «2.5» → 250 basis points; anything outside 0–30% or finer than 0.01% is refused. */
function percentToBps(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(value) || value < 0 || value > 30) return null;
  const bps = Math.round(value * 100);
  return Math.abs(bps - value * 100) < 1e-6 ? bps : null;
}

function CommissionForm({
  percent,
  setPercent,
  busy,
  failure,
  onSave,
}: {
  percent: string;
  setPercent: (value: string) => void;
  busy: boolean;
  failure: string | null;
  onSave: () => void;
}) {
  return (
    <Card as="section" look="lg soft" className={WIDE} data-testid="market-commission-card">
      <h3 className="flex items-center gap-2 text-sm font-bold text-codiq-text">
        <Store className="h-4 w-4 text-codiq-accent" /> {t("marketCommission.title")}
      </h3>
      <p className="mt-1 text-xs leading-6 text-codiq-text-secondary">
        {t("marketCommission.hint")}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs font-semibold text-codiq-text-secondary">
          <span>{t("marketCommission.label")}</span>
          <Input
            data-testid="market-commission-percent"
            value={percent}
            onChange={(event) => setPercent(event.target.value)}
            inputMode="decimal"
            className="w-32"
          />
        </label>
        <Button
          data-testid="market-commission-save"
          disabled={busy}
          onClick={onSave}
          className="rounded-xl"
        >
          {t("marketCommission.save")}
        </Button>
      </div>
      {failure ? <Notice tone="danger" size="sm" className="mt-2">{failure}</Notice> : null}
    </Card>
  );
}

function MarketCommissionCard() {
  const [percent, setPercent] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dashboardApi<{ commissionBps: number }>(URL)
      .then((result) => setPercent(String(result.commissionBps / 100)))
      .catch(() => setFailure(t("marketCommission.loadFailed")));
  }, []);

  async function save() {
    const commissionBps = percentToBps(percent);
    if (commissionBps === null) return setFailure(t("marketCommission.invalid"));
    setBusy(true);
    try {
      const result = await dashboardApi<{ commissionBps: number }>(URL, {
        method: "PUT",
        body: JSON.stringify({ commissionBps }),
      });
      setFailure(null);
      notifyDone(t("marketCommission.saved", { percent: result.commissionBps / 100 }));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("marketCommission.invalid"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <CommissionForm
      percent={percent}
      setPercent={setPercent}
      busy={busy}
      failure={failure}
      onSave={() => void save()}
    />
  );
}

export function PlansScreen() {
  return (
    <div className="space-y-5">
      <PlansManager />
      <AnnualMonthsCard />
      <MarketCommissionCard />
    </div>
  );
}
