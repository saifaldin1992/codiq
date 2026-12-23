/** One governorate: on or off, its fee, and its delivery window. */
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { wholeNumber } from "@/lib/whole-number";
import { DaysField } from "./days-field";
import type { Rate, RateChange } from "./use-rates";

type RowProps = {
  rate: Rate;
  label: string;
  busy: boolean;
  onSave: (change: RateChange) => void;
  onInvalid: (message: string) => void;
};

export function RateRow(props: RowProps) {
  const { rate, label, busy, onSave } = props;
  return (
    <div
      data-testid={`delivery-rate-${rate.governorate}`}
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl bg-codiq-surface-sunken px-4 py-3 ${rate.isEnabled ? "" : "opacity-80"}`}
    >
      <label className="flex min-w-0 items-center gap-3">
        <input
          data-testid={`delivery-toggle-${rate.governorate}`}
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-codiq-accent"
          checked={rate.isEnabled}
          disabled={busy}
          onChange={(event) => onSave({ isEnabled: event.target.checked })}
        />
        <span className="truncate text-sm font-bold text-codiq-text">{label}</span>
        {rate.isSuggested ? <Badge tone="warning">{t("deliveryRates.suggested")}</Badge> : null}
      </label>
      <Fee {...props} />
      <DaysField
        governorate={rate.governorate}
        minDays={rate.minDays}
        maxDays={rate.maxDays}
        disabled={busy}
        onSave={(days) => onSave({ days })}
        onInvalid={props.onInvalid}
      />
    </div>
  );
}

/** The price itself: saved when he leaves the box or presses Enter. */
function Fee({ rate, label, busy, onSave, onInvalid }: RowProps) {
  const [draft, setDraft] = useState(String(rate.amountIqd));
  useEffect(() => setDraft(String(rate.amountIqd)), [rate.amountIqd, rate.updatedAt]);

  function submit() {
    // Emptied to type a new price, then left: that is no price, not free delivery.
    if (!draft.trim()) return setDraft(String(rate.amountIqd));
    const amountIqd = wholeNumber(draft);
    if (amountIqd === null) return onInvalid(t("deliveryRates.badAmount"));
    if (amountIqd !== rate.amountIqd) onSave({ amountIqd });
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        <TextField
          aria-label={t("fieldName.deliveryFee", { governorate: label })}
          data-testid={`delivery-amount-${rate.governorate}`}
          type="number"
          min={0}
          step={250}
          inputMode="numeric"
          className="w-24 text-left font-semibold"
          value={draft}
          disabled={busy}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={submit}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
        <span className="text-xs font-semibold text-codiq-text-muted">
          {t("deliveryRates.currency")}
        </span>
      </div>
      <FreeLine rate={rate} draft={draft} />
    </>
  );
}

/** ق-476: a fee of zero is a choice, and it is said while it is being typed. */
function FreeLine({ rate, draft }: { rate: Rate; draft: string }) {
  if (!rate.isEnabled || (wholeNumber(draft) ?? rate.amountIqd) !== 0) return null;
  return (
    <p
      className="basis-full text-xs font-bold text-codiq-warning"
      data-testid={`delivery-free-${rate.governorate}`}
    >
      {t("deliveryRates.free")}
    </p>
  );
}
