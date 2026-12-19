/**
 * Decision ق-315 (س-8) — the shopper says what he wants back before he sends the request: the
 * same piece again (an exchange, sent at no price) or his money (a refund). Used by the store's
 * own order page and by the market's.
 */
import { t } from "@/i18n";

export type ReturnKind = "exchange" | "refund";

const KINDS = [
  { kind: "exchange", label: "returns.kindExchange", hint: "returns.kindExchangeHint" },
  { kind: "refund", label: "returns.kindRefund", hint: "returns.kindRefundHint" },
] as const;

export function ReturnKindPicker({
  value,
  onChange,
  name,
}: {
  value: ReturnKind;
  onChange: (kind: ReturnKind) => void;
  name: string;
}) {
  return (
    <fieldset className="grid gap-2" data-testid="return-kind">
      <legend className="mb-1 text-xs font-bold text-codiq-text">{t("returns.kindLegend")}</legend>
      {KINDS.map((option) => (
        <label
          key={option.kind}
          className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
            value === option.kind
              ? "border-codiq-accent bg-codiq-accent-soft"
              : "border-codiq-border bg-codiq-surface"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={option.kind}
            checked={value === option.kind}
            onChange={() => onChange(option.kind)}
            data-testid={`return-kind-${option.kind}`}
            className="mt-1"
          />
          <span>
            <span className="block font-bold text-codiq-text">{t(option.label)}</span>
            <span className="block text-xs text-codiq-text-muted">{t(option.hint)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
