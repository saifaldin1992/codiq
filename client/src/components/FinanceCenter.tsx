/**
 * codiq phase 17 — platform-owner finance center: period report per merchant,
 * settlement recording (append-only), and manual late-return adjustments.
 */
import { FinancePeriod } from "@/components/FinancePeriod";
import { useCallback, useEffect, useState } from "react";
import { Banknote, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { baghdadDayOf as dateOnly, useMonthToDate } from "@/lib/baghdad-time";
import { dayEndIso, dayStartIso } from "@/lib/baghdad-time";
import { netDue, receivedCard } from "./finance-received";
import { MerchantPayments } from "@/components/account/MerchantPayments";
import { SettleForm } from "@/components/account/SettleForm";
import { SettlementRow } from "@/components/account/SettlementRow";
import { accountText, balanceText, type SettledPeriod } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";
import type {
  Totals,
  MerchantRow,
  Report,
  SettlementPreview,
} from "./finance-center-types";
import { numberFormat as money } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const api = dashboardApi;

function TotalsCards({ totals }: { totals: Totals }) {
  const net = netDue(totals);
  const cards = [
    {
      label: "طلبات مكتملة (صافي)",
      value: money.format(totals.completedOrders - totals.reversedOrders),
    },
    { label: "مبيعات (صافي)", value: `${money.format(totals.subtotalIqd)} د.ع` },
    { label: "توصيل", value: `${money.format(totals.deliveryFeeIqd)} د.ع` },
    { label: "نقاط ولاء مستردة", value: `${money.format(totals.loyaltyDiscountIqd)} د.ع` },
    receivedCard(totals.receivedByMerchantIqd),
    { label: "عمولات المنصة", value: `${money.format(totals.commissionIqd)} د.ع` },
    {
      label: accountText(net < 0 ? "reportOwes" : "reportOwed"),
      value: accountText("amount", { amount: money.format(Math.abs(net)) }),
    },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
      {cards.map((card) => (
        <Card look="sm soft" key={card.label}>
          <p className="text-[11px] font-semibold text-codiq-text-muted">{card.label}</p>
          <p
            className="mt-1 text-lg font-bold text-codiq-text"
            data-testid={`finance-total-${card.label}`}
          >
            {card.value}
          </p>
        </Card>
      ))}
    </div>
  );
}

export function FinanceCenter() {
  // Review batch 7, ت-١: Baghdad's days — a UTC boundary dropped each one's first 3 hours.
  const period = useMonthToDate();
  const { from, to } = period;
  const [report, setReport] = useState<Report | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [settleFor, setSettleFor] = useState<MerchantRow | null>(null);
  const [preview, setPreview] = useState<SettlementPreview | null>(null);
  // 20-2: a merchant's settlement history is a keyset page, not a fixed 100.
  const [history, setHistory] = useState<{
    merchant: MerchantRow;
    rows: SettledPeriod[];
    nextCursor: string | null;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [adjustOrderId, setAdjustOrderId] = useState("");
  const [paymentsOf, setPaymentsOf] = useState<string | null>(null);

  const latest = useLatestOnly();
  const load = useCallback(async () => {
    try {
      const result = await latest(
        api<Report>(`/api/platform/finance/report?from=${dayStartIso(from)}&to=${dayEndIso(to)}`)
      );
      setReport(result);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      setReport(null);
    }
  }, [latest, from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  /**
   * ق-233: where THIS merchant's next period must begin — the instant his last
   * one ended, to the millisecond. The screen used to send the REPORT's date
   * range, which has nothing to do with him: every settlement after his first
   * left the hours between his last `periodTo` and some midnight in no
   * settlement and in no pending balance. The server and a database trigger
   * both refuse that now; this is what lets the operator succeed rather than
   * read a refusal.
   */
  async function settlementAnchor(merchant: MerchantRow): Promise<string | null> {
    const result = await api<{ settlements: SettledPeriod[] }>(
      `/api/platform/finance/settlements/${merchant.merchantId}?limit=1`
    );
    return result.settlements[0]?.periodTo ?? null;
  }

  /**
   * Audit 17-ب: the form states the amount BEFORE the button. The preview runs
   * the server's own settlement computation over the exact period the confirm
   * will send (anchored at his previous settlement, clamped to now), so the
   * figure read here is the figure recorded — or the confirm is refused.
   */
  async function openSettle(merchant: MerchantRow) {
    setSettleFor(merchant);
    setPreview(null);
    setFailure(null);
    try {
      // His first settlement has no anchor, so the chosen start stands; every
      // one after it continues exactly where the previous stopped.
      const anchor = await settlementAnchor(merchant);
      const query = new URLSearchParams({
        periodFrom: anchor ?? dayStartIso(from),
        periodTo: dayEndIso(to),
      });
      const result = await api<{ preview: SettlementPreview }>(
        `/api/platform/finance/settlements/${merchant.merchantId}/preview?${query.toString()}`
      );
      setPreview(result.preview);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      setSettleFor(null);
    }
  }

  async function settle(merchant: MerchantRow, note: string) {
    if (!preview) return;
    setBusy(true);
    setNotice(null);
    try {
      await api("/api/platform/finance/settlements", {
        method: "POST",
        body: JSON.stringify({
          merchantId: merchant.merchantId,
          periodFrom: preview.periodFrom,
          periodTo: preview.periodTo,
          expectedNetPayoutIqd: preview.netPayoutIqd,
          note,
        }),
      });
      setNotice(
        accountText("settled", {
          merchant: merchant.businessName,
          date: dateOnly(preview.periodTo),
          balance: balanceText(preview.closingBalanceIqd),
        })
      );
      setPaymentsOf(merchant.merchantId);
      await load();
      setSettleFor(null);
      setPreview(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  async function openHistory(merchant: MerchantRow, cursor?: string) {
    if (cursor) setLoadingMore(true);
    try {
      const query = new URLSearchParams({ limit: "50" });
      if (cursor) query.set("cursor", cursor);
      const result = await api<{ settlements: SettledPeriod[]; nextCursor: string | null }>(
        `/api/platform/finance/settlements/${merchant.merchantId}?${query.toString()}`
      );
      setHistory((current) => ({
        merchant,
        rows:
          cursor && current?.merchant.merchantId === merchant.merchantId
            ? [...current.rows, ...result.settlements]
            : result.settlements,
        nextCursor: result.nextCursor,
      }));
    } finally {
      setLoadingMore(false);
    }
  }

  async function adjust() {
    if (!adjustOrderId.trim()) return;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await api("/api/platform/finance/adjustments", {
        method: "POST",
        body: JSON.stringify({ orderId: adjustOrderId.trim(), note: "تسوية إرجاع خارج النافذة" }),
      });
      setNotice("سُجل قيد التسوية اليدوية للإرجاع المتأخر.");
      setAdjustOrderId("");
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-[1030px] space-y-5">
      <FinancePeriod
        period={period}
        onRefresh={() => void load()}
        title={
          <SectionLabel icon={Banknote}>
            السجل المالي — قيود لا تُعدَّل ولا تُحذف
          </SectionLabel>
        }
      />
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      {notice ? <Notice tone="success" testId="finance-notice">{notice}</Notice> : null}
      {report === null && !failure ? <LoadingLine /> : null}
      {report ? (
        <>
          <TotalsCards totals={report.totals} />
          <div className="space-y-2">
            {report.merchants.length === 0 ? (
              <p className="rounded-2xl bg-codiq-surface px-4 py-4 text-sm text-codiq-text-muted shadow-sm">
                لا توجد قيود مالية في هذه الفترة.
              </p>
            ) : null}
            {report.merchants.map((merchant) => (
              <Card
                look="sm"
                key={merchant.merchantId}
                data-testid={`finance-merchant-${merchant.email}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-codiq-text">
                      {merchant.businessName}
                    </p>
                    <p className="truncate text-xs text-codiq-text-muted" dir="ltr">
                      {merchant.email}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <Badge tone="neutral">
                      مبيعات: {money.format(merchant.totals.subtotalIqd)} د.ع
                    </Badge>
                    <Badge tone="accent">
                      عمولة: {money.format(merchant.totals.commissionIqd)} د.ع
                    </Badge>
                    {merchant.openingBalanceIqd ? (
                      <Badge tone="warning" data-testid="finance-balance">
                        {balanceText(merchant.openingBalanceIqd)}
                      </Badge>
                    ) : null}
                    {/* 19-د: delivery is outside the commission base by design (ADR-006), so
                        a merchant can move his takings into it. The ratio is shown BESIDE
                        the commission — the two were reported on this screen without ever
                        being related — and highlighted once delivery outweighs the goods,
                        which is the shape of the shift rather than a verdict on it. */}
                    {merchant.deliveryToSubtotalBps === null ? null : (
                      <Badge
                        tone={merchant.deliveryToSubtotalBps > 10000 ? "danger" : "neutral"}
                        title="نسبة أجور التوصيل إلى المبيعات في هذه الفترة"
                      >
                        توصيل/مبيعات: {(merchant.deliveryToSubtotalBps / 100).toFixed(1)}%
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-codiq-border-strong"
                      onClick={() => void openHistory(merchant)}
                    >
                      التسويات
                    </Button>
                    <Button
                      data-testid={`finance-payments-${merchant.email}`}
                      size="sm"
                      variant="outline"
                      aria-expanded={paymentsOf === merchant.merchantId}
                      onClick={() =>
                        setPaymentsOf(
                          paymentsOf === merchant.merchantId ? null : merchant.merchantId
                        )
                      }
                    >
                      {accountText("payments")}
                    </Button>
                    <Button
                      data-testid={`finance-settle-${merchant.email}`}
                      size="sm"
                      disabled={busy}
                      className="bg-codiq-accent text-codiq-on-fill hover:bg-codiq-accent-hover"
                      onClick={() => void openSettle(merchant)}
                    >
                      تسوية الفترة
                    </Button>
                  </div>
                </div>
                {settleFor?.merchantId === merchant.merchantId ? (
                  <SettleForm
                    preview={preview}
                    busy={busy}
                    onSettle={(note) => void settle(merchant, note)}
                    onCancel={() => {
                      setSettleFor(null);
                      setPreview(null);
                    }}
                  />
                ) : null}
                {paymentsOf === merchant.merchantId ? (
                  <MerchantPayments
                    merchantId={merchant.merchantId}
                    balanceIqd={merchant.openingBalanceIqd}
                    onChanged={(message) => {
                      setNotice(message);
                      void load();
                    }}
                  />
                ) : null}
                {history?.merchant.merchantId === merchant.merchantId ? (
                  <div className="mt-3 space-y-1.5 rounded-xl bg-codiq-surface-sunken p-3">
                    {history.rows.length === 0 ? (
                      <p className="text-xs text-codiq-text-muted">
                        لا توجد تسويات مسجلة لهذا التاجر.
                      </p>
                    ) : null}
                    {history.rows.map((row) => (
                      <SettlementRow key={row.id} row={row} viewer="platform" />
                    ))}
                    <LoadMoreButton
                      cursor={history.nextCursor}
                      busy={loadingMore}
                      onLoad={(cursor) => void openHistory(merchant, cursor)}
                      testId="platform-settlements-more"
                    />
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        </>
      ) : null}

      <div className="rounded-[24px] border border-codiq-border bg-codiq-surface-sunken p-5">
        <p className="mb-3 flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
          <Scale className="h-4 w-4 text-codiq-accent" /> تسوية إرجاع خارج نافذة الـ15
          يوماً (قيد يدوي لا يُعدَّل)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            data-testid="finance-adjust-order"
            value={adjustOrderId}
            onChange={(event) => setAdjustOrderId(event.target.value)}
            placeholder="معرّف الطلب (UUID)"
            className="h-9 flex-1"
            dir="ltr"
          />
          <Button
            data-testid="finance-adjust-submit"
            size="sm"
            disabled={busy || !adjustOrderId.trim()}
            onClick={() => void adjust()}
            className="bg-codiq-danger text-codiq-on-fill hover:bg-codiq-danger-hover"
          >
            تسجيل قيد الإرجاع
          </Button>
        </div>
      </div>
    </div>
  );
}
