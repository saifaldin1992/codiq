/**
 * codiq phase 16 — platform-owner subscription assignment; phase 30 adds what each merchant has
 * paid and the form that records a payment (manual collection until 25أ, ق-272).
 */
import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Notice } from "@/components/ui/notice";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { MerchantPayments, useOwnerDashboard } from "@/components/account/MerchantPayments";
import { Button } from "@/components/ui/button";
import { accountText, iqd, type PaymentMethod } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";
import { confirmPlanChange } from "@/lib/plan-change";
import { fetchPage, refetchPages } from "@/lib/paged-list";
import {
  BillingChip,
  PaymentReceivedToggle,
  RecordPaymentForm,
  type BillingState,
  type SubscriptionPayment,
} from "@/components/SubscriptionBilling";
import { dayFormat } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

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
  renewalPriceIqd: number | null;
};
type PlanRow = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  monthlyPriceIqd: number;
};

const api = dashboardApi;
const MERCHANTS = "/api/platform/merchants?limit=50";

type AssignPlan = (
  merchant: MerchantRow,
  planCode: string,
  paid: PaymentMethod | null
) => Promise<void>;

/** The plan he is moved to, and whether its first month was paid (ق-272). */
function PlanControls({
  merchant,
  plans,
  busy,
  onAssign,
}: {
  merchant: MerchantRow;
  plans: PlanRow[];
  busy: boolean;
  onAssign: AssignPlan;
}) {
  const [paid, setPaid] = useState<PaymentMethod | null>(null);
  return (
    <>
      <PaymentReceivedToggle paid={paid} disabled={busy} onChange={setPaid} />
      <SelectField
        aria-label={t("fieldName.merchantPlan", { name: merchant.email })}
        data-testid="subscription-plan-select"
        fieldSize="sm"
        className="w-auto font-semibold"
        value={merchant.plan?.code ?? ""}
        disabled={busy}
        onChange={(event) => void onAssign(merchant, event.target.value, paid)}
      >
        {merchant.plan ? null : <option value="">اختر خطة</option>}
        {plans.map((plan) => (
          <option key={plan.code} value={plan.code}>
            {plan.name}
          </option>
        ))}
      </SelectField>
    </>
  );
}

/** One merchant: his plan, what he has paid, and the payment that comes next. */
function MerchantSubscriptionRow({
  merchant,
  plans,
  busy,
  onAssign,
  onRecord,
  onCorrected,
}: {
  merchant: MerchantRow;
  plans: PlanRow[];
  busy: boolean;
  onAssign: AssignPlan;
  onRecord: (input: SubscriptionPayment) => Promise<boolean>;
  onCorrected: (message: string) => void;
}) {
  // ق-410: the owner opens a merchant's payments here to take back one written by mistake.
  const isOwner = useOwnerDashboard();
  const [paymentsOpen, setPaymentsOpen] = useState(false);
  return (
    <Card
      look="sm"
      data-testid={`subscription-row-${merchant.email}`}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-codiq-text">{merchant.businessName}</p>
        <p className="truncate text-xs text-codiq-text-muted" dir="ltr">
          {merchant.email}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="neutral">متاجر: {merchant.storeCount}</Badge>
        <Badge tone="accent">{merchant.plan?.name ?? "بلا خطة"}</Badge>
        {merchant.isTrial && merchant.subscriptionEndsAt ? (
          <Badge data-testid="subscription-trial-badge" tone="warning">
            تجربة حتى {dayFormat.format(new Date(merchant.subscriptionEndsAt))}
          </Badge>
        ) : null}
        <BillingChip state={merchant.billingState} paidThrough={merchant.paidThrough} />
        <PlanControls merchant={merchant} plans={plans} busy={busy} onAssign={onAssign} />
        {merchant.paidThrough ? (
          <RecordPaymentForm
            busy={busy}
            monthlyPriceIqd={merchant.renewalPriceIqd}
            onRecord={onRecord}
          />
        ) : null}
        {isOwner ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            data-testid="subscription-payments"
            aria-expanded={paymentsOpen}
            onClick={() => setPaymentsOpen(!paymentsOpen)}
          >
            {accountText("payments")}
          </Button>
        ) : null}
      </div>
      {paymentsOpen ? (
        <MerchantPayments
          key={merchant.paidThrough ?? ""}
          merchantId={merchant.id}
          onChanged={onCorrected}
        />
      ) : null}
    </Card>
  );
}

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

  async function assign(merchant: MerchantRow, planCode: string, paid: PaymentMethod | null) {
    const merchantId = merchant.id;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const merchantName = merchant.businessName;
      const answer = await confirmPlanChange({
        merchantId,
        merchantName,
        planCode,
        paid,
      });
      if (!answer) return;
      await api(`/api/platform/merchants/${merchantId}/subscription`, {
        method: "PUT",
        body: JSON.stringify({ planCode, ...answer }),
      });
      setNotice("أُسند الاشتراك الجديد وأصبح نافذاً فوراً.");
      await load(merchants?.length ?? 0);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(merchantId: string, input: SubscriptionPayment) {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const url = `/api/platform/merchants/${merchantId}/subscription/payments`;
      const { payment } = await api<{ payment: { amountIqd: number } }>(url, {
        method: "POST",
        body: JSON.stringify(input),
      });
      setNotice(accountText("recordedPlan", { amount: iqd(payment.amountIqd) }));
      await load(merchants?.length ?? 0);
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-[1030px] space-y-4">
      <div className="flex items-center justify-between">
        <SectionLabel icon={CreditCard}>
          اشتراكات التجار — إسناد يدوي حتى مرحلة الفوترة
        </SectionLabel>
        <RefreshButton onClick={() => void load()} />
      </div>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      {notice ? (
        <Notice tone="success" testId="subscription-notice">
          {notice}
        </Notice>
      ) : null}
      {merchants === null && !failure ? <LoadingLine /> : null}
      {merchants?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">لا يوجد تجار بعد.</p>
      ) : null}
      <div className="space-y-2">
        {merchants?.map((merchant) => (
          <MerchantSubscriptionRow
            key={merchant.id}
            merchant={merchant}
            plans={plans}
            busy={busy}
            onAssign={assign}
            onRecord={(input) => recordPayment(merchant.id, input)}
            onCorrected={(message) => {
              setNotice(message);
              void load(merchants.length);
            }}
          />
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
