/**
 * ق-409, ق-414 — every payment between a merchant and Codiq, newest first: he and the owner read
 * the same list. A corrected payment stays in it and says so. Codiq's side reads the account
 * as it is now above it.
 */
import { useCallback, useEffect, useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import {
  accountText as say,
  balanceText,
  failureText,
  type AccountNow,
  type AccountViewer,
  type PaymentLine,
} from "@/lib/account";
import { arPaymentMethods } from "@/i18n/ar-account";
import { dayFormat, iqd, numberFormat } from "@/lib/locale";
import { fetchPage } from "@/lib/paged-list";

const DIRECTION = {
  merchant: { from_merchant: "fromYou", to_merchant: "toYou" },
  platform: { from_merchant: "fromMerchant", to_merchant: "toMerchant" },
} as const;

function paymentDetail(row: PaymentLine, viewer: AccountViewer) {
  return [
    row.kind === "subscription"
      ? say("forSubscription", { months: numberFormat.format(row.months ?? 0) })
      : say("forAccount"),
    arPaymentMethods[row.method],
    row.reference ? say("reference", { ref: row.reference }) : null,
    row.note,
    viewer === "platform" ? say("recordedBy", { name: row.recordedByLabel }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function PaymentRow({
  row,
  viewer,
  onCorrect,
}: {
  row: PaymentLine;
  viewer: AccountViewer;
  onCorrect?: (row: PaymentLine) => void;
}) {
  return (
    <div
      data-testid="account-payment"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-codiq-surface px-3 py-2 text-xs text-codiq-text-secondary shadow-sm"
    >
      <span className="min-w-0">
        <b className={row.correctedAt ? "text-codiq-text-muted line-through" : "text-codiq-text"}>
          {say(DIRECTION[viewer][row.direction])} {iqd(row.amountIqd)}
        </b>{" "}
        <span className="text-codiq-text-muted">{paymentDetail(row, viewer)}</span>
      </span>
      <span className="flex items-center gap-2">
        {dayFormat.format(new Date(row.paidAt))}
        {row.correctedAt ? <Badge tone="neutral">{say("corrected")}</Badge> : null}
        {onCorrect && !row.correctedAt ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            data-testid="account-payment-correct"
            onClick={() => onCorrect(row)}
          >
            {say("correct")}
          </Button>
        ) : null}
      </span>
    </div>
  );
}

/** The number a payment answers, with the plan in it; and how a net payment is written down. */
function AccountLine({ account }: { account: AccountNow }) {
  const { dueToCodiqIqd, dueToMerchantIqd, subscriptionDueIqd, balanceIqd } = account;
  return (
    <div className="text-xs text-codiq-text-secondary" data-testid="account-now">
      <p className="font-bold text-codiq-text">
        {say("accountNow", { balance: balanceText(dueToMerchantIqd - dueToCodiqIqd) })}
      </p>
      {subscriptionDueIqd > 0 && balanceIqd !== 0 ? (
        <p>
          {say("accountPlan", {
            plan: numberFormat.format(subscriptionDueIqd),
            orders: balanceText(balanceIqd),
          })}{" "}
          {balanceIqd > 0 ? say("accountNetPaid") : null}
        </p>
      ) : null}
    </div>
  );
}

export function PaymentsList({
  url,
  viewer,
  onCorrect,
}: {
  url: string;
  viewer: AccountViewer;
  /** The owner's: takes a payment back. A list that was changed is given a new `key`. */
  onCorrect?: (row: PaymentLine) => void;
}) {
  const [rows, setRows] = useState<PaymentLine[] | null>(null);
  const [account, setAccount] = useState<AccountNow | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(
    async (after?: string) => {
      setBusy(true);
      try {
        const page = await fetchPage<PaymentLine>(url, "payments", after);
        setRows((current) => (after ? [...(current ?? []), ...page.rows] : page.rows));
        setAccount((page.body.account as AccountNow | undefined) ?? null);
        setCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure(failureText(error));
      } finally {
        setBusy(false);
      }
    },
    [url]
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (!rows && failure) return <NotRead why={failure} onRetry={() => void load()} />;
  if (!rows) return <LoadingLine className="text-xs" />;
  return (
    <div className="space-y-1.5" data-testid="account-payments">
      {account ? <AccountLine account={account} /> : null}
      {rows.length === 0 ? (
        <p className="text-xs text-codiq-text-muted">{say("noPayments")}</p>
      ) : null}
      {rows.map((row) => (
        <PaymentRow key={row.id} row={row} viewer={viewer} onCorrect={onCorrect} />
      ))}
      <Notice tone="danger">{failure}</Notice>
      <LoadMoreButton cursor={cursor} busy={busy} onLoad={(after) => void load(after)} />
    </div>
  );
}
