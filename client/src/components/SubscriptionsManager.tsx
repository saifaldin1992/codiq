/**
 * codiq phase 16 — platform-owner subscription assignment; phase 30 adds what each merchant has
 * paid and the form that records a payment (manual collection until 25أ, ق-272).
 */
import { useCallback, useEffect, useState } from "react";
import { CircleAlert, CreditCard, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi } from "@/lib/dashboard-api";
import { fetchPage, refetchPages } from "@/lib/paged-list";
import {
  BillingChip,
  PaymentReceivedToggle,
  RecordPaymentForm,
  type BillingState,
} from "@/components/SubscriptionBilling";

type MerchantRow = {
  id: string;
  email: string;
  businessName: string;
  isActive: boolean;
  storeCount: number;
  plan: { code: string; name: string } | null;
  subscriptionEndsAt?: string | null;
  isTrial?: boolean;
  billingState?: BillingState;
  paidThrough?: string | null;
};
const dayFormat = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium" });
type PlanRow = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  monthlyPriceIqd: number;
};

const api = dashboardApi;
const MERCHANTS = "/api/platform/merchants?limit=50";

export function SubscriptionsManager() {
  const [merchants, setMerchants] = useState<MerchantRow[] | null>(null);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Review batch 7, ت-٤: the list is paged (50 a page) and this screen read page one only, so
  // merchant 51 could never be put on a plan. «تحميل المزيد» follows the cursor, and a reload
  // after an assignment fetches the pages already shown — the owner stays where he was.
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // ق-272: per merchant, was the first month paid when he is moved to a paid plan.
  const [paidNow, setPaidNow] = useState<Record<string, boolean>>({});

  const load = useCallback(async (keep = 0) => {
    try {
      const [page, plansResult] = await Promise.all([
        refetchPages<MerchantRow>(MERCHANTS, "merchants", keep),
        api<{ plans: PlanRow[] }>("/api/platform/plans"),
      ]);
      setMerchants(page.rows);
      setCursor(page.nextCursor);
      setPlans(plansResult.plans.filter((plan) => plan.isActive));
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      setMerchants(null);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function loadMore(after: string) {
    setLoadingMore(true);
    try {
      const page = await fetchPage<MerchantRow>(MERCHANTS, "merchants", after);
      setMerchants((current) => [...(current ?? []), ...page.rows]);
      setCursor(page.nextCursor);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function assign(merchantId: string, planCode: string) {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await api(`/api/platform/merchants/${merchantId}/subscription`, {
        method: "PUT",
        body: JSON.stringify({ planCode, paymentReceived: paidNow[merchantId] === true }),
      });
      const paid = plans.find((plan) => plan.code === planCode)?.monthlyPriceIqd ?? 0;
      setNotice(
        paid === 0 || paidNow[merchantId]
          ? "أُسند الاشتراك الجديد وأصبح نافذاً فوراً."
          : "أُسند الاشتراك — الدفعة مستحقّة الآن وبدأ إمهال الأيّام السبعة."
      );
      await load(merchants?.length ?? 0);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(merchantId: string, input: { months: number; note?: string }) {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await api(`/api/platform/merchants/${merchantId}/subscription/payments`, {
        method: "POST",
        body: JSON.stringify(input),
      });
      setNotice("سُجّلت الدفعة — والمتجر يعمل للزبائن إن كان معلَّقاً.");
      await load(merchants?.length ?? 0);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-[1030px] space-y-4">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-[var(--codiq-accent)]">
          <CreditCard className="h-4 w-4" /> اشتراكات التجار — إسناد يدوي حتى مرحلة الفوترة
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void load()}
          className="rounded-xl text-[var(--codiq-text-secondary)]"
        >
          <RefreshCw className="ml-1 h-4 w-4" /> تحديث
        </Button>
      </div>
      {failure ? (
        <p className="flex items-center gap-2 rounded-2xl bg-[var(--codiq-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-danger)]">
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
      {notice ? (
        <p
          data-testid="subscription-notice"
          className="rounded-2xl bg-[var(--codiq-success-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-success)]"
        >
          {notice}
        </p>
      ) : null}
      {merchants === null && !failure ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">
          <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التحميل…
        </p>
      ) : null}
      {merchants?.length === 0 ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">لا يوجد تجار بعد.</p>
      ) : null}
      <div className="space-y-2">
        {merchants?.map((merchant) => (
          <div
            key={merchant.id}
            data-testid={`subscription-row-${merchant.email}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-4 py-3 shadow-sm"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#263650]">{merchant.businessName}</p>
              <p className="truncate text-xs text-[var(--codiq-text-muted)]" dir="ltr">
                {merchant.email}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-[var(--codiq-neutral-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--codiq-text-muted)]">
                متاجر: {merchant.storeCount}
              </span>
              <span className="rounded-full bg-[var(--codiq-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-accent-hover)]">
                {merchant.plan?.name ?? "بلا خطة"}
              </span>
              {merchant.isTrial && merchant.subscriptionEndsAt ? (
                <span
                  data-testid="subscription-trial-badge"
                  className="rounded-full bg-[var(--codiq-warning-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-text-secondary)]"
                >
                  تجربة حتى {dayFormat.format(new Date(merchant.subscriptionEndsAt))}
                </span>
              ) : null}
              <BillingChip state={merchant.billingState} paidThrough={merchant.paidThrough} />
              <PaymentReceivedToggle
                checked={paidNow[merchant.id] === true}
                disabled={busy}
                onChange={(value) =>
                  setPaidNow((current) => ({ ...current, [merchant.id]: value }))
                }
              />
              <select
                data-testid="subscription-plan-select"
                className="rounded-lg border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-2 py-1.5 text-xs font-semibold"
                value={merchant.plan?.code ?? ""}
                disabled={busy}
                onChange={(event) => void assign(merchant.id, event.target.value)}
              >
                {merchant.plan ? null : <option value="">اختر خطة</option>}
                {plans.map((plan) => (
                  <option key={plan.code} value={plan.code}>
                    {plan.name}
                  </option>
                ))}
              </select>
              {merchant.paidThrough ? (
                <RecordPaymentForm
                  busy={busy}
                  onRecord={(input) => recordPayment(merchant.id, input)}
                />
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <LoadMoreButton
        cursor={cursor}
        busy={loadingMore}
        onLoad={(after) => void loadMore(after)}
        testId="subscriptions-more"
      />
    </div>
  );
}
