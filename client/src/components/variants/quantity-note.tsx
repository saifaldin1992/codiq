/**
 * Ideas study ع-9 — a variant's quantity note («5×5 مل»): the small line the product pages
 * print beside a variant's name, and the merchant's optional field that writes it.
 */
import { t } from "@/i18n";
import { VariantField } from "./variant-field";

/** The note beside the variant's name; nothing when the variant has none. */
export function QuantityNote({ note }: { note?: string | null }) {
  if (!note) return null;
  return (
    <span data-testid="variant-quantity-note" className="mr-1.5 text-[11px] font-medium opacity-80">
      {note}
    </span>
  );
}

/** The merchant's field: optional, up to 40 characters; an empty note clears it. */
export function QuantityNoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <VariantField
      label={t("variants.quantityNote")}
      data-testid="variant-quantity-note-input"
      placeholder={t("variants.quantityNoteHint")}
      maxLength={40}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
