/**
 * Phase 30 (ق-269, ق-272) — the owner's side of paying for a plan: where each merchant stands,
 * and the form that records money received. Collection is manual until a payment gateway (25أ).
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { dayFormat } from "@/lib/locale";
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
    <Badge data-testid="billing-chip" className={chip.className}>{chip.label}</Badge>
  );
}

/** ق-272: asked wherever a merchant is moved to a paid plan. */
export function PaymentReceivedToggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-codiq-text-secondary">
      <input
        type="checkbox"
        data-testid="payment-received"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      استلمت دفعة الشهر الأوّل
    </label>
  );
}

const MONTH_OPTIONS = [
  [1, "شهر"],
  [2, "شهران"],
  [3, "3 أشهر"],
  [6, "6 أشهر"],
  [12, "12 شهراً"],
] as const;

/** Records money received; the store held for it comes back on the next request. */
export function RecordPaymentForm({
  busy,
  onRecord,
}: {
  busy: boolean;
  onRecord: (input: { months: number; note?: string }) => Promise<void>;
}) {
  const [months, setMonths] = useState(1);
  const [note, setNote] = useState("");
  return (
    <form
      data-testid="record-payment"
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void onRecord({ months, note: note.trim() || undefined }).then(() => setNote(""));
      }}
    >
      <SelectField
        aria-label="عدد الأشهر"
        fieldSize="sm"
        className="w-auto font-semibold"
        value={months}
        disabled={busy}
        onChange={(event) => setMonths(Number(event.target.value))}
      >
        {MONTH_OPTIONS.map(([count, label]) => (
          <option key={count} value={count}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField
        aria-label="ملاحظة الدفعة"
        placeholder="ملاحظة (اختياري)"
        maxLength={300}
        fieldSize="sm"
        className="w-36"
        value={note}
        disabled={busy}
        onChange={(event) => setNote(event.target.value)}
      />
      <Button type="submit" size="sm" disabled={busy} className="rounded-xl text-xs">
        تسجيل دفعة
      </Button>
    </form>
  );
}
