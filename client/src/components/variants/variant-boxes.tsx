/** What the merchant types of one option: its name, code, price, stock and quantity note. */
import { Input } from "@/components/catalog/shared";
import type { VariantDraft } from "@/components/variant-draft";
import { t } from "@/i18n";

type Props = {
  draft: VariantDraft;
  setDraft: (draft: VariantDraft) => void;
  includeStock: boolean;
};

export function VariantBoxes({ draft, setDraft, includeStock }: Props) {
  return (
    <>
      <Input
        required
        label={t("variants.formName")}
        value={draft.name}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
      />
      <Input
        required={!includeStock}
        placeholder={t("productForm.codeAuto")}
        label={t("variants.formCode")}
        value={draft.sku}
        onChange={(event) => setDraft({ ...draft, sku: event.target.value })}
      />
      <Input
        required
        type="number"
        min="0"
        label={t("variants.formPrice")}
        value={draft.priceIqd}
        onChange={(event) => setDraft({ ...draft, priceIqd: event.target.value })}
      />
      {includeStock ? (
        <Input
          type="number"
          min="0"
          label={t("variants.formStock")}
          value={draft.stockQuantity}
          onChange={(event) => setDraft({ ...draft, stockQuantity: event.target.value })}
        />
      ) : null}
      <Input
        type="number"
        min="0"
        label={t("variants.formThreshold")}
        value={draft.lowStockThreshold}
        onChange={(event) => setDraft({ ...draft, lowStockThreshold: event.target.value })}
      />
    </>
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
    <Input
      label={t("variants.quantityNote")}
      data-testid="variant-quantity-note-input"
      placeholder={t("variants.quantityNoteHint")}
      maxLength={40}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
