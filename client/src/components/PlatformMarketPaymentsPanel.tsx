/**
 * «المدفوعات الإلكترونيّة» — every card payment and instalment plan in the
 * market, newest first, with its state and what was refunded. Says plainly
 * when the TEST providers are on, and when online payment is off.
 */
import { useCallback, useEffect, useState } from "react";
import { dashboardCall as call, failureText } from "@/lib/dashboard-api";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { iqd, LOCALE } from "@/lib/locale";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { NotRead } from "@/components/ui/not-read";
import { useLatestRequest } from "@/hooks/useLatestRequest";

type Payment = {
  id: string;
  method: string;
  provider: string;
  status: string;
  statusLabel: string;
  amountIqd: number;
  refundedIqd: number;
  months: number | null;
  monthlyIqd: number | null;
  createdAt: string;
  store: { name: string; slug: string };
  order: { orderNumber: string; status: string } | null;
  shopperPhone: string;
};
type Page = { mode: "off" | "fake"; payments: Payment[]; nextCursor: string | null };
const filters = () => [
  ["", "الكلّ"],
  ["pending", "بانتظار الدفع"],
  ["paid", "مدفوعة"],
  ["approved", "تقسيط معتمد"],
  ["refunding", t("marketContent.refunding")],
  ["refunded", "مُستردّة"],
  ["expired", "منتهية"],
];

export function PlatformMarketPaymentsPanel() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState<Page | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const begin = useLatestRequest();
  const load = useCallback(
    async (cursor?: string) => {
      const isCurrent = begin();
      try {
        const next = await call<Page>(
          `/api/platform/market/payments?limit=30${status ? `&status=${status}` : ""}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`
        );
        if (!isCurrent()) return;
        setFailure(null);
        setPage((current) =>
          cursor && current ? { ...next, payments: [...current.payments, ...next.payments] } : next
        );
      } catch (error) {
        if (isCurrent()) setFailure(failureText(error));
      }
    },
    [status, begin]
  );
  useEffect(() => {
    setPage(null);
    void load();
  }, [load]);
  return (
    <div className="max-w-[1030px] space-y-4" data-testid="platform-market-payments">
      {failure ? <NotRead why={failure} onRetry={() => void load()} /> : null}
      {page?.mode === "fake" ? (
        <p
          className="rounded-2xl bg-codiq-warning-soft px-4 py-3 text-sm font-semibold text-codiq-warning"
          data-testid="payments-test-mode"
        >
          المزوّدون التجريبيّون مفعّلون — لا تُسحب أموال حقيقيّة. اربط البوابة وجهات التقسيط عند
          التعاقد.
        </p>
      ) : null}
      {page?.mode === "off" ? (
        <p className="rounded-2xl bg-codiq-neutral-soft px-4 py-3 text-sm text-codiq-text-secondary">
          الدفع الإلكترونيّ غير مفعّل — السوق يقبل الدفع نقداً فقط.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {filters().map(([value, label]) => (
          <Button
            key={value}
            type="button"
            variant={status === value ? "default" : "outline"}
            onClick={() => setStatus(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {!page ? (
        failure ? null : <LoadingSkeleton />
      ) : !page.payments.length ? (
        <p className="text-sm text-codiq-text-muted">لا مدفوعات هنا.</p>
      ) : (
        <div className="overflow-x-auto rounded-[24px] border border-codiq-border bg-codiq-surface">
          <table className="w-full text-sm">
            <thead className="text-xs text-codiq-text-muted">
              <tr>
                <th className="p-3 text-right">الطلب</th>
                <th className="p-3 text-right">المتجر</th>
                <th className="p-3 text-right">الطريقة</th>
                <th className="p-3 text-right">المبلغ</th>
                <th className="p-3 text-right">الحالة</th>
                <th className="p-3 text-right">الوقت</th>
              </tr>
            </thead>
            <tbody>
              {page.payments.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-codiq-border"
                  data-testid="payments-row"
                >
                  <td className="p-3 font-bold" dir="ltr">
                    {row.order?.orderNumber ?? "—"}
                  </td>
                  <td className="p-3">{row.store.name}</td>
                  <td className="p-3">
                    {row.method === "card"
                      ? "بطاقة"
                      : row.method === "partner"
                        ? "التطبيق الشريك"
                        : `أقساط ${row.months?.toLocaleString(LOCALE) ?? ""} × ${row.monthlyIqd ? iqd(row.monthlyIqd) : ""}`}
                    <span className="block text-[10px] text-codiq-text-muted">
                      {row.provider} · {row.shopperPhone}
                    </span>
                  </td>
                  <td className="p-3 font-black">
                    {iqd(row.amountIqd)}
                    {row.refundedIqd ? (
                      <span className="block text-[10px] text-codiq-success">
                        مُسترد {iqd(row.refundedIqd)}
                      </span>
                    ) : null}
                  </td>
                  <td className="p-3">{row.statusLabel}</td>
                  <td className="p-3 text-xs text-codiq-text-muted">
                    {new Date(row.createdAt).toLocaleString(LOCALE, { timeZone: "Asia/Baghdad" })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page?.nextCursor ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => void load(page.nextCursor ?? undefined)}
        >
          المزيد
        </Button>
      ) : null}
    </div>
  );
}
