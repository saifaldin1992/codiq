/**
 * ق-409, ق-410 — a merchant's payments on the owner's screens: the list, the form that adds one,
 * and the correction of one written by mistake.
 */
import { useState } from "react";
import { useLocation } from "wouter";
import { PaymentsList } from "@/components/account/PaymentsList";
import { RecordPayment } from "@/components/account/RecordPayment";
import { Notice } from "@/components/ui/notice";
import { askText } from "@/components/ui/confirm-dialog";
import { accountText as say, failureText, type PaymentLine } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";

/** Taking a payment back is the owner's alone; his team reads the same list without it. */
export const useOwnerDashboard = () => useLocation()[0].startsWith("/platform/dashboard");

const correctionUrl = (merchantId: string, row: PaymentLine) =>
  row.kind === "account"
    ? `/api/platform/finance/payments/${merchantId}/${row.id}/correction`
    : `/api/platform/merchants/${merchantId}/subscription/payments/${row.id}/correction`;

export function MerchantPayments({
  merchantId,
  balanceIqd,
  onChanged,
}: {
  merchantId: string;
  /** The account's balance, where payments on it are recorded; absent, the list alone. */
  balanceIqd?: number;
  onChanged: (message: string) => void;
}) {
  const isOwner = useOwnerDashboard();
  const [version, setVersion] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const changed = (message: string) => {
    setFailure(null);
    setVersion((current) => current + 1);
    onChanged(message);
  };

  async function correct(row: PaymentLine) {
    const detail = say(row.kind === "account" ? "correctDetail" : "correctSubscriptionDetail");
    const reason = await askText(say("correctAsk"), { detail, confirmLabel: say("correct") });
    if (!reason) return;
    try {
      await dashboardApi(correctionUrl(merchantId, row), {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      changed(say("correctedNotice"));
    } catch (error) {
      setFailure(failureText(error));
    }
  }

  return (
    <div className="mt-3 w-full space-y-3 rounded-xl bg-codiq-surface-sunken p-3">
      {balanceIqd === undefined ? null : (
        <RecordPayment merchantId={merchantId} balanceIqd={balanceIqd} onRecorded={changed} />
      )}
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      <PaymentsList
        key={version}
        url={`/api/platform/finance/payments/${merchantId}`}
        viewer="platform"
        onCorrect={isOwner ? (row) => void correct(row) : undefined}
      />
    </div>
  );
}
