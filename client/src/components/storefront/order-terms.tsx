/** ق-526 — what a store asks of an order: its least amount, and a second number to call. */
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

type Below = { left: number; minimumIqd: number | null | undefined; className?: string };

/** How much is left to the least order; nothing once he is there. */
export function BelowMinimum({ left, minimumIqd, className = "" }: Below) {
  if (!left || !minimumIqd) return null;
  return (
    <p role="status" data-testid="below-minimum" className={`text-sm font-bold ${className}`}>
      {t("orderTerms.below", { minimum: iqd(minimumIqd), left: iqd(left) })}
    </p>
  );
}

type Second = { value: string; onChange: (typed: string) => void };

export function SecondPhone({ value, onChange }: Second) {
  return (
    <label className="block space-y-2 text-sm font-bold text-codiq-text-secondary">
      {t("orderTerms.second")}{" "}
      <span className="text-xs font-semibold text-codiq-text-muted">
        {t("orderTerms.optional")}
      </span>
      <TextField
        data-testid="second-phone"
        type="tel"
        inputMode="tel"
        dir="ltr"
        maxLength={40}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="text-left"
      />
      <span className="block text-xs font-normal leading-6 text-codiq-text-muted">
        {t("orderTerms.secondHint")}
      </span>
    </label>
  );
}
