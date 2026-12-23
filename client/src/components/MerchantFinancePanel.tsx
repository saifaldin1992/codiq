/**
 * codiq phase 17 — merchant finance view: period totals from the append-only
 * ledger, recent entries, and the settlements the platform recorded.
 */
import { FinancePeriod } from "@/components/FinancePeriod";
import { useCallback, useEffect, useRef, useState } from "react";
import { Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { MerchantWalletCard } from "@/components/MerchantWalletCard";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useMonthToDate } from "@/lib/baghdad-time";
import { dayEndIso, dayStartIso } from "@/lib/baghdad-time";
import type { Entry, Totals } from "@/lib/merchant-finance-types";
import { PaymentsList } from "@/components/account/PaymentsList";
import { SettlementRow } from "@/components/account/SettlementRow";
import { accountText, type SettledPeriod } from "@/lib/account";
import { iqd, LOCALE, numberFormat as money } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { dashboardApi } from "@/lib/dashboard-api";

type Report = { totals: Totals; entries: Entry[]; nextCursor?: string | null };
type SettlementsPage = { settlements: SettledPeriod[]; nextCursor?: string | null };
const NO_PAGE = "تعذر تحميل التسويات.";
const percent = new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 2 });
const ENTRY_LABELS: Record<string, { label: string; className: string }> = {
  order_completed: {
    label: accountText("entryCompleted"),
    className: "bg-codiq-success-soft text-codiq-success",
  },
  order_returned: {
    label: accountText("entryReturned"),
    className: "bg-codiq-danger-soft text-codiq-danger",
  },
  manual_adjustment: {
    label: accountText("entryManual"),
    className: "bg-codiq-danger-soft text-codiq-danger-on-soft",
  },
};

export function MerchantFinancePanel({ storeSlug }: { storeSlug?: string }) {
  // Review batch 7, ت-١: Baghdad's month and days — a UTC boundary dropped the first three
  // hours of every Baghdad day from the report.
  const period = useMonthToDate();
  const { from, to } = period;
  /** `load` says which load this is: a page or answer of an older one is never merged into it. */
  const [report, setReport] = useState<(Report & { range: string; load: number }) | null>(null);
  // A cleared date field is "" — no period to ask for, and dayStartIso("") throws.
  const range = from && to ? `from=${dayStartIso(from)}&to=${dayEndIso(to)}` : null;
  const latest = useRef(0);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [settlements, setSettlements] = useState<SettledPeriod[] | null>(null);
  // 20-2: settlements were capped at 100 with no page 2, so a merchant in his
  // third year could not reach his first year's payouts — on the screen that
  // exists to prove what he was paid.
  const [settlementsCursor, setSettlementsCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = ++latest.current;
    if (!range) return setFailure("اختر تاريخ البداية والنهاية.");
    try {
      const [reportBody, settlementsBody] = await Promise.all([
        dashboardApi<Report>(`/api/merchant/finance/report?${range}`, {}, "تعذر تحميل التقرير."),
        dashboardApi<SettlementsPage>("/api/merchant/finance/settlements?limit=50", {}, NO_PAGE),
      ]);
      if (id !== latest.current) return;
      setReport({ ...reportBody, range, load: id });
      setSettlements(settlementsBody.settlements);
      setSettlementsCursor(settlementsBody.nextCursor ?? null);
      setFailure(null);
    } catch (error) {
      if (id === latest.current)
        setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    }
  }, [range]);
  useEffect(() => {
    void load();
  }, [load]);

  // The entries are a page of the period; older ones follow the cursor.
  async function loadMoreEntries(cursor: string, page: { range: string; load: number }) {
    setLoadingEntries(true);
    try {
      const body = await dashboardApi<Report>(
        `/api/merchant/finance/report?${page.range}&cursor=${encodeURIComponent(cursor)}`,
        {},
        accountText("movementsFailed")
      );
      // The report was reloaded while this page was on its way: it belongs to a report gone.
      setReport((current) =>
        current?.load === page.load
          ? {
              ...current,
              entries: [...current.entries, ...body.entries],
              nextCursor: body.nextCursor,
            }
          : current
      );
    } catch (error) {
      if (page.load === latest.current) setFailure((error as Error).message ?? "خطأ غير متوقع.");
    } finally {
      setLoadingEntries(false);
    }
  }

  async function loadMoreSettlements(cursor: string) {
    setLoadingMore(true);
    try {
      const body = await dashboardApi<SettlementsPage>(
        `/api/merchant/finance/settlements?limit=50&cursor=${encodeURIComponent(cursor)}`,
        {},
        NO_PAGE
      );
      setSettlements((current) => [...(current ?? []), ...body.settlements]);
      setSettlementsCursor(body.nextCursor ?? null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="max-w-[1030px] space-y-5">
      <MerchantWalletCard storeSlug={storeSlug} />
      <FinancePeriod
        period={period}
        onRefresh={() => void load()}
        title={
          <SectionLabel icon={Banknote}>
            {accountText("ledger")}
          </SectionLabel>
        }
      />
      <Notice tone="danger">{failure}</Notice>
      {report === null && !failure ? (
        <LoadingLine />
      ) : null}
      {report ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="finance-totals">
            {[
              {
                label: accountText("completedOrders"),
                value: money.format(report.totals.completedOrders - report.totals.reversedOrders),
              },
              { label: accountText("sales"), value: iqd(report.totals.subtotalIqd) },
              { label: accountText("delivery"), value: iqd(report.totals.deliveryFeeIqd) },
              {
                label: accountText("platformCommission"),
                value: iqd(report.totals.commissionIqd),
              },
            ].map((card) => (
              <Card look="sm soft" key={card.label}>
                <p className="text-[11px] font-semibold text-codiq-text-muted">{card.label}</p>
                <p className="mt-1 text-base font-bold text-codiq-text sm:text-lg">{card.value}</p>
              </Card>
            ))}
          </div>
          <Card>
            <p className="mb-3 text-sm font-bold text-codiq-text">{accountText("movements")}</p>
            {report.entries.length === 0 ? (
              <p
                data-testid="merchant-finance-empty"
                className="text-sm text-codiq-text-muted"
              >
                {accountText("noMovements")}
              </p>
            ) : null}
            <div className="space-y-1.5">
              {report.entries.map((entry) => {
                const kind = ENTRY_LABELS[entry.entryType] ?? {
                  label: entry.entryType,
                  className: "bg-codiq-neutral-soft text-codiq-text-muted",
                };
                return (
                  <div
                    key={entry.id}
                    data-testid="merchant-finance-entry"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-codiq-surface px-3 py-2.5 text-xs"
                  >
                    <span className="font-bold text-codiq-text" dir="ltr">
                      {entry.order.orderNumber}
                    </span>
                    <span className="text-codiq-text-muted">{entry.store.name}</span>
                    <span className="text-codiq-text-secondary">
                      مبيعات {money.format(entry.subtotalIqd)} · عمولة{" "}
                      {iqd(entry.commissionIqd)} (
                      {percent.format(entry.commissionBps / 10000)})
                    </span>
                    <Badge size="sm" className={kind.className}>{kind.label}</Badge>
                  </div>
                );
              })}
            </div>
            {report.nextCursor && report.range === range ? (
              <Button
                variant="link"
                size="xs"
                type="button"
                data-testid="merchant-finance-more"
                disabled={loadingEntries}
                onClick={() => void loadMoreEntries(report.nextCursor!, report)}
                className="mt-3"
              >
                {loadingEntries ? "جارٍ التحميل…" : accountText("olderMovements")}
              </Button>
            ) : null}
          </Card>
          <div className="rounded-[24px] border border-codiq-border bg-codiq-surface-sunken p-5">
            <p className="mb-3 text-sm font-bold text-codiq-text">{accountText("settlements")}</p>
            {settlements?.length === 0 ? (
              <p className="text-xs text-codiq-text-muted">{accountText("noSettlements")}</p>
            ) : null}
            <div className="space-y-1.5">
              {settlements?.map((settlement) => (
                <SettlementRow key={settlement.id} row={settlement} viewer="merchant" />
              ))}
            </div>
            <LoadMoreButton
              cursor={settlementsCursor}
              busy={loadingMore}
              onLoad={(cursor) => void loadMoreSettlements(cursor)}
              testId="merchant-settlements-more"
            />
          </div>
          <div className="rounded-[24px] border border-codiq-border bg-codiq-surface-sunken p-5">
            <p className="mb-3 text-sm font-bold text-codiq-text">{accountText("payments")}</p>
            <PaymentsList url="/api/merchant/finance/payments" viewer="merchant" />
          </div>
        </>
      ) : null}
    </div>
  );
}
