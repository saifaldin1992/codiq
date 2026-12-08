/**
 * Phase 30 (ق-269, ق-272) — the owner's side of paying for a plan: where each merchant stands,
 * and the form that records money received. Collection is manual until a payment gateway (25أ).
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";

export type BillingState = "current" | "past_due" | "suspended";

const dayFormat = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium" });

const CHIPS: Record<Exclude<BillingState, "current">, { label: string; className: string }> = {
  past_due: {
    label: "متأخّر — في الإمهال",
    className: "bg-[var(--codiq-warning-soft)] text-[var(--codiq-text-secondary)]",
  },
  suspended: {
    label: "معلَّق — المتجر في الصيانة للزبائن",
    className: "bg-[var(--codiq-danger-soft)] text-[var(--codiq-danger)]",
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
      <span
        data-testid="billing-chip"
        className="rounded-full bg-[var(--codiq-success-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-success)]"
      >
        مدفوع حتى {dayFormat.format(new Date(paidThrough))}
      </span>
    );
  const chip = CHIPS[state];
  return (
    <span
      data-testid="billing-chip"
      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${chip.className}`}
    >
      {chip.label}
    </span>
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
    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--codiq-text-secondary)]">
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
      <select
        aria-label="عدد الأشهر"
        className="rounded-lg border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-2 py-1.5 text-xs font-semibold"
        value={months}
        disabled={busy}
        onChange={(event) => setMonths(Number(event.target.value))}
      >
        {MONTH_OPTIONS.map(([count, label]) => (
          <option key={count} value={count}>
            {label}
          </option>
        ))}
      </select>
      <input
        aria-label="ملاحظة الدفعة"
        placeholder="ملاحظة (اختياري)"
        maxLength={300}
        className="w-36 rounded-lg border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-2 py-1.5 text-xs"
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
