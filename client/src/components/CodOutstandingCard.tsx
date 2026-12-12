/**
 * Ideas study ج-4 — «المبالغ المطلوبة» on the merchant's home: the cash-on-delivery his couriers
 * collected over the last thirty days and have not yet handed him, from the same reconciliation
 * the delivery center shows (ق-246). Silent when the capability is off or nothing is owed.
 */
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { HandCoins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi } from "@/lib/dashboard-api";
import { formatIqd } from "@/lib/price-label";
import { t } from "@/i18n";

const WINDOW_DAYS = 30;
type Totals = { delivered: number; collectedIqd: number; outstandingIqd: number };

export function CodOutstandingCard({ storeSlug, href }: { storeSlug?: string; href: string }) {
  const [, navigate] = useLocation();
  const [totals, setTotals] = useState<Totals | null>(null);

  useEffect(() => {
    if (!storeSlug) return;
    const from = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
    dashboardApi<{ totals: Totals }>(
      `/api/merchant/stores/${encodeURIComponent(storeSlug)}/orders/cod-reconciliation?from=${encodeURIComponent(from)}`
    )
      .then((report) => setTotals(report.totals))
      .catch(() => setTotals(null));
  }, [storeSlug]);

  if (!totals || totals.outstandingIqd <= 0) return null;
  return (
    <section
      data-testid="home-cod-outstanding"
      className="rounded-[22px] border border-codiq-border bg-codiq-surface p-5 shadow-sm"
    >
      <p className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <HandCoins className="h-4 w-4 text-codiq-accent" />
        {t("codOutstanding.title")}
      </p>
      <p className="mt-2 text-2xl font-black tabular-nums text-codiq-text">
        {formatIqd.format(totals.outstandingIqd)} {t("codOutstanding.currency")}
      </p>
      <p className="mt-1 text-[11px] text-codiq-text-muted">
        {t("codOutstanding.hint", {
          days: WINDOW_DAYS,
          collected: formatIqd.format(totals.collectedIqd),
        })}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3 w-full rounded-xl"
        onClick={() => navigate(href)}
      >
        {t("codOutstanding.open")}
      </Button>
    </section>
  );
}
