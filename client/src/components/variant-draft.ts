/** The variant editor's record and draft shapes — split from VariantManager.tsx (size). */
import type { OptionRow } from "@/components/variants/options-editor";
import { t } from "@/i18n";
import { requireWhole } from "@/lib/whole-number";

export type ProductVariantRecord = {
  id: string;
  productId: string;
  sku: string;
  name: string;
  priceIqd: number;
  stockQuantity: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  isDefault: boolean;
  isActive: boolean;
  position: number;
  options: Record<string, unknown>;
  swatch: string | null;
  quantityNote: string | null;
};
export type VariantDraft = {
  name: string;
  sku: string;
  priceIqd: string;
  stockQuantity: string;
  lowStockThreshold: string;
  isActive: boolean;
  options: OptionRow[];
  swatch: string | null;
  quantityNote: string;
};
export const emptyDraft: VariantDraft = {
  name: "",
  sku: "",
  priceIqd: "",
  stockQuantity: "0",
  lowStockThreshold: "0",
  isActive: true,
  options: [],
  swatch: null,
  quantityNote: "",
};
export function draftFromVariant(variant: ProductVariantRecord): VariantDraft {
  return {
    name: variant.name,
    sku: variant.sku,
    priceIqd: String(variant.priceIqd),
    stockQuantity: String(variant.stockQuantity),
    lowStockThreshold: String(variant.lowStockThreshold),
    isActive: variant.isActive,
    options: Object.entries(variant.options ?? {}).map(([key, value]) => ({
      key,
      value: String(value),
    })),
    swatch: variant.swatch ?? null,
    quantityNote: variant.quantityNote ?? "",
  };
}

/** What a save sends; a number box left empty is refused by its name (ق-478). */
export function bodyFromDraft(draft: VariantDraft) {
  const { name, sku, isActive, swatch, quantityNote } = draft;
  const rows = draft.options.filter((row) => row.key.trim());
  return {
    name,
    sku,
    priceIqd: requireWhole(draft.priceIqd, t("variants.formPrice")),
    lowStockThreshold: requireWhole(draft.lowStockThreshold, t("variants.formThreshold")),
    isActive,
    options: Object.fromEntries(rows.map((row) => [row.key.trim(), row.value.trim()])),
    swatch,
    quantityNote,
  };
}
