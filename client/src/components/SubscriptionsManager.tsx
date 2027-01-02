/**
 * codiq phase 16 — platform-owner subscription assignment; phase 30 adds what each merchant has
 * paid and the form that records a payment (manual collection until 25أ, ق-272).
 */
import "@/i18n/for-platform-directories"; // first: its words
import { FirstOfferLine, OfferBadge, type OfferSeats } from "@/components/account/FirstOfferLine";
import { PlanControls, type PlanRow } from "@/components/account/PlanControls";
import { useState } from "react";
import { CreditCard } from "lucide-react";
import {
  DirectoryHead,
  DirectoryRows,
  DirectorySearch,
} from "@/components/platform-directories/parts";
import { PanelNotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { usePausedWords } from "@/hooks/usePausedWords";
import { t } from "@/i18n";
import { usePaged } from "@/messaging/usePaged";
import { MerchantPayments, useOwnerDashboard } from "@/components/account/MerchantPayments";
import { Button } from "@/components/ui/button";
import { accountText, type FirstPayment } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";
import { confirmPlanChange } from "@/lib/plan-change";
import {
  BillingChip,
  RecordPaymentForm,
  type BillingState,
  type SubscriptionPayment,
} from "@/components/SubscriptionBilling";
import { day, iqd } from "@/lib/locale";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { FirstOfferView } from "@shared/plans/first-offer";

type MerchantRow = {
  id: string;
  email: string;
  businessName: string;
  isActive: boolean;
  storeCount: number;
  plan: { code: string; name: string } | null;
  /** ق-181: a free month, and its last day. */
  trialEndsAt?: string | null;
  isTrial?: boolean;
  billingState?: BillingState;
  paidThrough?: string | null;
  renewalPriceIqd: number | null;
  offer?: FirstOfferView | null;
};

type AssignPlan = (planCode: string, paid: FirstPayment | null) => Promise<boolean>;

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
        <Badge tone="neutral">{t("directory.storeCount", { n: merchant.storeCount })}</Badge>
        <Badge tone="accent">{merchant.plan?.name ?? t("directory.noPlan")}</Badge>
        {merchant.isTrial && merchant.trialEndsAt ? (
          <Badge data-testid="subscription-trial-badge" tone="warning">
            تجربة حتى {day(merchant.trialEndsAt)}
          </Badge>
        ) : null}
        <OfferBadge offer={merchant.offer} />
        <BillingChip state={merchant.billingState} paidThrough={merchant.paidThrough} />
        <PlanControls merchant={merchant} plans={plans} busy={busy} onMove={onAssign} />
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

/** The two acts on a merchant's subscription, each said once it is done. */
function useSubscriptionActs(reload: () => Promise<unknown>) {
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const start = () => {
    setNotice(null);
    setFailure(null);
  };
  const assign = ({ id, businessName }: MerchantRow): AssignPlan => {
    return (planCode, paid) =>
      act(async () => {
        start();
        const change = { merchantId: id, merchantName: businessName, planCode, paid };
        const answer = await confirmPlanChange(change);
        if (!answer) return false;
        await dashboardApi(`/api/platform/merchants/${id}/subscription`, {
          method: "PUT",
          body: JSON.stringify({ planCode, ...answer }),
        });
        setNotice(accountText("assigned"));
        await reload();
      });
  };
  const record = ({ id }: MerchantRow, input: SubscriptionPayment) =>
    act(async () => {
      start();
      const { payment } = await dashboardApi<{ payment: { amountIqd: number } }>(
        `/api/platform/merchants/${id}/subscription/payments`,
        { method: "POST", body: JSON.stringify(input) }
      );
      setNotice(accountText("recordedPlan", { amount: iqd(payment.amountIqd) }));
      await reload();
    });
  const corrected = (message: string) => {
    setNotice(message);
    void reload();
  };
  return { busy, failure, notice, assign, record, corrected };
}

export function SubscriptionsManager() {
  const [typed, setTyped] = useState("");
  const words = usePausedWords(typed);
  const list = usePaged<MerchantRow>(
    `/api/platform/merchants?${new URLSearchParams({ limit: "50", q: words })}`,
    "merchants"
  );
  const plans = usePanelRead<PlanRow[]>("/api/platform/plans", "plans");
  const offer = usePanelRead<OfferSeats | null>("/api/platform/first-offer", "offer");
  const acts = useSubscriptionActs(() => Promise.all([list.reload(), offer.reload()]));
  const offered = (plans.view ?? []).filter((plan) => plan.isActive);
  return (
    <div className="max-w-[1030px] space-y-4">
      <DirectoryHead
        title={<SectionLabel icon={CreditCard}>{accountText("subscriptions")}</SectionLabel>}
        onRefresh={list.reload}
      />
      <FirstOfferLine offer={offer.view} />
      <DirectorySearch
        words={typed}
        onWords={setTyped}
        hint={t("directory.findMerchant")}
        testId="subscriptions-search"
      />
      <Notice tone="danger">{acts.failure}</Notice>
      <Notice tone="success" testId="subscription-notice">
        {acts.notice}
      </Notice>
      <PanelNotRead
        of={accountText("plans")}
        why={plans.unread}
        onRetry={() => void plans.reload()}
      />
      <DirectoryRows list={list} none={t("directory.noMerchant")} testId="subscriptions">
        {(merchant) => (
          <MerchantSubscriptionRow
            key={merchant.id}
            merchant={merchant}
            plans={offered}
            busy={acts.busy}
            onAssign={acts.assign(merchant)}
            onRecord={(input) => acts.record(merchant, input)}
            onCorrected={acts.corrected}
          />
        )}
      </DirectoryRows>
    </div>
  );
}
