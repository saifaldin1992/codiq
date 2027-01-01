/**
 * Phase 30 (ق-269, ق-272) — the owner's side of paying for a plan: where each merchant stands,
 * and the form that records money received. Collection is manual until a payment gateway (25أ).
 */
import { PaidOnField, PaymentForm, PaymentMethodField } from "@/components/account/RecordPayment";
import { accountText, type FirstPayment, paidAtOf, type PaymentMethod } from "@/lib/account";
import { Button } from "@/components/ui/button";
import { baghdadToday } from "@/lib/baghdad-time";
import { dayFormat, iqd } from "@/lib/locale";
import { Badge } from "@/components/ui/badge";
import { SelectField, TextField } from "@/components/ui/field";

export type BillingState = "current" | "past_due" | "suspended";

const CHIPS: Record<Exclude<BillingState, "current">, { label: string; className: string }> = {
  past_due: {
    label: "متأخّر — في الإمهال",
    className: "bg-codiq-warning-soft text-codiq-text-secondary",
  },
  suspended: {
    label: "معلَّق — المتجر في الصيانة للزبائن",
    className: "bg-codiq-danger-soft text-codiq-danger",
  },
};

/** «مدفوع حتى …» while paid up, the warning chip when late, nothing when not billed. */
export function BillingChip({
  state,
  paidThrough,
}: {
  state?: BillingState;
  paidThrough?: string | null;
}) {
  if (!paidThrough) return null;
  if (!state || state === "current")
    return (
      <Badge data-testid="billing-chip" tone="success">
        مدفوع حتى {dayFormat.format(new Date(paidThrough))}
      </Badge>
    );
  const chip = CHIPS[state];
  return (
    <Badge data-testid="billing-chip" className={chip.className}>
      {chip.label}
    </Badge>
  );
}

/** ق-272, ق-409, ق-561: asked wherever a merchant is moved to a paid plan — and, once paid, how. */
export function PaymentReceivedToggle({
  paid,
  onChange,
  disabled,
}: {
  paid: FirstPayment | null;
  onChange: (paid: FirstPayment | null) => void;
  disabled?: boolean;
}) {
  const received = (
    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-codiq-text-secondary">
      <input
        type="checkbox"
        data-testid="payment-received"
        checked={paid !== null}
        disabled={disabled}
        onChange={({ target }) =>
          onChange(target.checked ? { method: "zaincash", day: baghdadToday() } : null)
        }
      />
      استلمت دفعة الشهر الأوّل
    </label>
  );
  if (!paid) return received;
  return (
    <>
      {received}
      <PaymentMethodField
        disabled={disabled}
        value={paid.method}
        onChange={(method) => onChange({ ...paid, method })}
      />
      <PaidOnField
        disabled={disabled}
        value={paid.day}
        onChange={(day) => onChange({ ...paid, day })}
      />
    </>
  );
}

const MONTH_OPTIONS = [
  [1, "شهر"],
  [2, "شهران"],
  [3, "3 أشهر"],
  [6, "6 أشهر"],
  [12, "12 شهراً"],
] as const;

export type SubscriptionPayment = {
  requestId: string;
  months: number;
  method: PaymentMethod;
  paidAt?: string;
  note?: string;
};

/** Records money received; the store held for it comes back on the next request. */
export function RecordPaymentForm({
  busy,
  monthlyPriceIqd,
  onRecord,
}: {
  busy: boolean;
  /** ق-415: what a month of this payment costs. */
  monthlyPriceIqd: number | null;
  /** Resolves true once the payment is written. */
  onRecord: (input: SubscriptionPayment) => Promise<boolean>;
}) {
  const send = (fields: FormData, requestId: string) =>
    onRecord({
      requestId,
      months: Number(fields.get("months")),
      method: fields.get("method") as PaymentMethod,
      paidAt: paidAtOf(String(fields.get("paidOn") ?? "")),
      note: String(fields.get("note") ?? "").trim() || undefined,
    });
  return (
    <PaymentForm
      testId="record-payment"
      className="flex flex-wrap items-center gap-2"
      onSend={send}
    >
      <SelectField
        name="months"
        aria-label="عدد الأشهر"
        fieldSize="sm"
        className="w-auto font-semibold"
        defaultValue={1}
        disabled={busy}
      >
        {MONTH_OPTIONS.map(([count, label]) => (
          <option key={count} value={count}>
            {label}
          </option>
        ))}
      </SelectField>
      {monthlyPriceIqd ? (
        <span className="text-xs text-codiq-text-muted" data-testid="renewal-price">
          {accountText("monthPrice", { price: iqd(monthlyPriceIqd) })}
        </span>
      ) : null}
      <PaymentMethodField disabled={busy} />
      <PaidOnField disabled={busy} />
      <TextField
        name="note"
        aria-label="ملاحظة الدفعة"
        placeholder="ملاحظة (اختياري)"
        maxLength={300}
        fieldSize="sm"
        className="w-36"
        disabled={busy}
      />
      <Button type="submit" size="sm" disabled={busy} className="text-xs">
        تسجيل دفعة
      </Button>
    </PaymentForm>
  );
}
