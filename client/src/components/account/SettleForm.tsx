/**
 * Audit 17-ب, ق-409 — the owner closes a period. The form states the amount before the button:
 * the preview is the server's own computation over the period the confirm sends, with the balance
 * before the period and the balance after it, so what is read here is what is recorded.
 */
import { FromTo } from "@/components/FromTo";
import type { SettlementPreview } from "@/components/finance-center-types";
import { receivedPart } from "@/components/finance-received";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingLine } from "@/components/ui/loading-line";
import { accountText as say, balanceText, type AccountViewer } from "@/lib/account";
import { baghdadDayOf as dateOnly } from "@/lib/baghdad-time";
import { iqd, numberFormat as money } from "@/lib/locale";

/** «الرصيد قبلها»، «حساب الفترة»، «الرصيد بعدها», on the form and on each settlement. */
export function BalanceChain(props: {
  opening: number;
  net: number;
  closing: number;
  viewer?: AccountViewer;
}) {
  const steps = [
    ["accountOpening", balanceText(props.opening, props.viewer)],
    ["accountNet", iqd(props.net)],
    ["accountClosing", balanceText(props.closing, props.viewer)],
  ] as const;
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1" data-testid="settlement-balances">
      {steps.map(([key, value]) => (
        <span key={key}>
          {say(key)}: <b className="text-codiq-text">{value}</b>
        </span>
      ))}
    </span>
  );
}

function PreviewCard({ preview }: { preview: SettlementPreview }) {
  return (
    <div
      data-testid="finance-settle-preview"
      className="rounded-xl bg-codiq-surface px-4 py-3 text-[11px] leading-6 text-codiq-text-muted shadow-sm"
    >
      <p className="font-semibold">
        {say(preview.netPayoutIqd < 0 ? "periodOwes" : "periodOwed")}{" "}
        <FromTo from={dateOnly(preview.periodFrom)} to={dateOnly(preview.periodTo)} />
      </p>
      <p
        data-testid="finance-settle-amount"
        className="mt-1 font-display text-2xl font-extrabold tabular-nums text-codiq-text"
      >
        {say("amount", { amount: money.format(Math.abs(preview.netPayoutIqd)) })}
      </p>
      <p className="mt-1">
        {say("settleSum", {
          sales: money.format(preview.subtotalIqd),
          delivery: money.format(preview.deliveryFeeIqd),
          points: money.format(preview.loyaltyDiscountIqd),
          received: receivedPart(preview.receivedByMerchantIqd),
          commission: money.format(preview.commissionIqd),
          orders: money.format(preview.ordersCount),
        })}
      </p>
      {preview.platformDiscountIqd ? (
        <p data-testid="finance-settle-platform-coupons" className="mt-1 text-codiq-accent">
          {say("settleCoupons", { amount: money.format(preview.platformDiscountIqd) })}
        </p>
      ) : null}
      <BalanceChain
        opening={preview.openingBalanceIqd}
        net={preview.netPayoutIqd}
        closing={preview.closingBalanceIqd}
      />
    </div>
  );
}

export function SettleForm({
  preview,
  busy,
  onSettle,
  onCancel,
}: {
  preview: SettlementPreview | null;
  busy: boolean;
  onSettle: (note: string) => void;
  onCancel: () => void;
}) {
  return (
    <form
      className="mt-3 space-y-2 rounded-xl bg-codiq-surface-sunken p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSettle(String(new FormData(event.currentTarget).get("note") ?? ""));
      }}
    >
      {preview ? <PreviewCard preview={preview} /> : <LoadingLine className="text-xs" />}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          name="note"
          aria-label={say("noteLabel")}
          placeholder={say("noteLabel")}
          className="h-9 flex-1"
        />
        <Button
          data-testid="finance-settle-confirm"
          size="sm"
          disabled={busy || !preview}
          className="bg-codiq-success text-codiq-on-fill hover:bg-codiq-success-hover"
        >
          {say("settleConfirm")}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>
          {say("cancel")}
        </Button>
      </div>
      <p className="text-[11px] text-codiq-text-muted">{say("settleThenPay")}</p>
    </form>
  );
}
