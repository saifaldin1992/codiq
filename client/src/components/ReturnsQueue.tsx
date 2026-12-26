/**
 * CD-3 — the merchant's returns queue.
 *
 * The screen states the consequence before he acts, because approving here is
 * not a note: it moves the order to «مرتجع» and reverses the sale in the ledger,
 * exactly as if he had done it from the orders screen. A button that looked like
 * an acknowledgement and quietly reversed money would be the worst kind of
 * surprise.
 *
 * It also shows the DEADLINE, and warns as it nears. After it, approving still
 * works but the automatic reversal no longer does — the platform owner has to
 * adjust it by hand, and the merchant deserves to know that before it costs him.
 */
import "@/i18n/for-returns"; // first: its words
import { useCallback, useEffect, useState } from "react";
import { Clock3, RotateCcw } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { iqd, LOCALE, numberFormat as money } from "@/lib/locale";
import { CallCustomer } from "@/components/returns/call-customer";
import { t } from "@/i18n";
import { askApproval } from "@/components/returns/ask-approval";
import { InspectionLink } from "@/components/returns/InspectionLink";
import { ReturnWindowCard } from "@/components/returns/ReturnWindowCard";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { TextField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyLine } from "@/components/ui/empty-state";
import { dashboardApi } from "@/lib/dashboard-api";

type ReturnRequest = {
  id: string;
  status: string;
  kind: "refund" | "exchange";
  exchangeOrder: { id: string; orderNumber: string } | null;
  reason: string;
  decisionNote: string | null;
  decidedAt: string | null;
  reversalDeadline: string;
  createdAt: string;
  order: { id: string; orderNumber: string; totalIqd: number; status: string };
  customer: { fullName: string; phone: string | null };
};

const day = (value: string) =>
  new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "long", day: "numeric" }).format(
    new Date(value)
  );
const daysLeft = (iso: string) => Math.floor((new Date(iso).getTime() - Date.now()) / 86_400_000);

const STATUS_LABEL: Record<string, { label: string; tint: string }> = {
  requested: {
    label: "بانتظار ردّك",
    tint: "bg-codiq-warning-soft text-codiq-warning",
  },
  approved: {
    label: "موافَق عليه",
    tint: "bg-codiq-success-soft text-codiq-success",
  },
  rejected: { label: "مرفوض", tint: "bg-codiq-danger-soft text-codiq-danger" },
  withdrawn: {
    label: "سحبه الزبون",
    tint: "bg-codiq-neutral-soft text-codiq-text-secondary",
  },
};

const APPROVE_LABEL = {
  refund: "returns.approveRefund",
  exchange: "returns.approveExchange",
} as const;

export function ReturnsQueue({ storeSlug }: { storeSlug: string }) {
  const [requests, setRequests] = useState<ReturnRequest[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** The return just approved: what happened to it, and where its pieces are. */
  const [approved, setApproved] = useState<ReturnRequest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectFor, setRejectFor] = useState<string | null>(null);
  const [note, setNote] = useState("");

  // 20-2: oldest first and keyset-paged. The queue used to answer with a fixed
  // twenty rows and no way past them.
  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      try {
        const query = new URLSearchParams({ limit: "25" });
        if (cursor) query.set("cursor", cursor);
        const body = await dashboardApi<{ requests: ReturnRequest[]; nextCursor?: string }>(
          `/api/merchant/stores/${encodeURIComponent(storeSlug)}/returns?${query.toString()}`,
          {},
          "تعذر تحميل طلبات الإرجاع."
        );
        setRequests((current) => (cursor ? [...(current ?? []), ...body.requests] : body.requests));
        setNextCursor(body.nextCursor ?? null);
        setFailure(null);
      } catch (error) {
        setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      } finally {
        setLoadingMore(false);
      }
    },
    [storeSlug]
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function decide(item: ReturnRequest, approve: boolean, why?: string) {
    if (approve && !(await askApproval(item))) return;
    setBusyId(item.id);
    setApproved(null);
    try {
      await dashboardApi(
        `/api/merchant/stores/${encodeURIComponent(storeSlug)}/returns/${item.id}/decision`,
        { method: "POST", body: JSON.stringify({ approve, ...(approve ? {} : { note: why }) }) },
        "تعذر حفظ القرار."
      );
      setRejectFor(null);
      setNote("");
      setFailure(null);
      if (approve) setApproved(item);
      await load();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-[1030px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionLabel icon={RotateCcw}>طلبات الإرجاع</SectionLabel>
        <RefreshButton iconOnly onClick={() => void load()} />
      </div>

      <ReturnWindowCard storeSlug={storeSlug} />
      {/* Said before he presses, not after he is surprised. */}
      <p className="rounded-2xl bg-codiq-accent-soft px-4 py-3 text-[13px] leading-6 text-codiq-text">
        الموافقة هنا <b className="font-bold">تُرجع الطلب فعلياً</b>: تنقله إلى «مرتجع» وتعكس البيع
        في سجلك المالي — تماماً كما لو فعلتها من شاشة الطلبات. والرفض يحتاج سبباً{" "}
        <b className="font-bold">يقرؤه الزبون</b>. كلا القرارين يُسجَّل في سجل نشاط متجرك.
        <br />
        {t("returns.exchangeNote")}
      </p>

      <Notice tone="danger">{failure}</Notice>
      {approved ? (
        <div className="space-y-2">
          <Notice tone="success" testId="return-approved">
            {t(`returns.done.${approved.kind}`, { number: approved.order.orderNumber })}
          </Notice>
          {approved.kind === "refund" ? (
            <InspectionLink storeSlug={storeSlug} label={t("returns.inspect")} />
          ) : null}
        </div>
      ) : null}
      {!requests && !failure ? (
        <LoadingLine />
      ) : null}
      {requests && requests.length === 0 ? (
        <EmptyLine>لا طلبات إرجاع.</EmptyLine>
      ) : null}

      <ul className="space-y-2">
        {(requests ?? []).map((item) => {
          const status = STATUS_LABEL[item.status] ?? {
            label: item.status,
            tint: "bg-codiq-neutral-soft text-codiq-text-secondary",
          };
          const left = daysLeft(item.reversalDeadline);
          const open = item.status === "requested";
          return (
            <Card as="li" look="sm" key={item.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-codiq-text">
                    الطلب <span dir="ltr">{item.order.orderNumber}</span>
                  </span>
                  <span className="text-[11px] text-codiq-text-muted">
                    {iqd(item.order.totalIqd)} · {item.customer.fullName}
                  </span>
                  <CallCustomer phone={item.customer.phone} />
                  <Badge className={status.tint}>{status.label}</Badge>
                  <span data-testid="return-kind-badge" className="text-[11px] font-bold">
                    {t(item.kind === "exchange" ? "returns.kindExchange" : "returns.kindRefund")}
                  </span>
                </div>
                {open ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item, true)}
                      className="bg-codiq-accent hover:bg-codiq-accent-hover"
                    >
                      {t(APPROVE_LABEL[item.kind])}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={() => {
                        setRejectFor(item.id);
                        setNote("");
                      }}
                      className="border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft"
                    >
                      ارفض
                    </Button>
                  </div>
                ) : null}
              </div>

              <p className="mt-1.5 text-[13px] leading-6 text-codiq-text-secondary">
                سبب الزبون: {item.reason}
              </p>
              {item.exchangeOrder ? (
                <p data-testid="return-exchange-order" className="mt-1 text-[12px] font-bold">
                  {t("returns.exchangeSent", { number: item.exchangeOrder.orderNumber })}
                </p>
              ) : null}
              {item.decisionNote ? (
                <p className="mt-1 text-[12px] text-codiq-text-muted">
                  ردّك: {item.decisionNote}
                </p>
              ) : null}

              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-codiq-text-muted">
                <span>طُلب في {day(item.createdAt)}</span>
                {open ? (
                  <span
                    className={`flex items-center gap-1 ${left <= 3 ? "font-bold text-codiq-danger" : ""}`}
                  >
                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                    {left > 0
                      ? `يتبقى ${money.format(left)} يوماً على العكس المالي التلقائي`
                      : "انتهت مهلة العكس التلقائي — الموافقة الآن تحتاج تسوية يدوية من المالك"}
                  </span>
                ) : null}
              </p>

              {rejectFor === item.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void decide(item, false, note.trim());
                  }}
                  className="mt-2.5 space-y-2 rounded-xl bg-codiq-surface-sunken px-3 py-2.5"
                >
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-codiq-text-secondary">
                      سبب الرفض (مطلوب — يراه الزبون)
                    </span>
                    <TextField
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      maxLength={1000}
                      required
                      placeholder="مثال: المنتج مستعمل ولا يقبل الإرجاع"
                    />
                  </label>
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyId === item.id || !note.trim()}
                      className="bg-codiq-accent hover:bg-codiq-accent-hover"
                    >
                      تأكيد الرفض
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setRejectFor(null)}
                      className="text-codiq-text-secondary"
                    >
                      إلغاء
                    </Button>
                  </div>
                </form>
              ) : null}
            </Card>
          );
        })}
      </ul>
      <LoadMoreButton
        cursor={nextCursor}
        busy={loadingMore}
        onLoad={(cursor) => void load(cursor)}
        testId="returns-queue-more"
      />
    </div>
  );
}
