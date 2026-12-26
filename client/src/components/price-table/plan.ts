/** ق-532 — the rows of the table, and what a change over the picked ones would write. */
import { type PriceAction, priceAfter } from "@shared/merchant/price-change";
import { t } from "@/i18n";
import { counted } from "@/lib/offer";

export type PriceRow = {
  id: string;
  name: string;
  sku: string;
  category: string | null;
  isActive: boolean;
  compareAtPriceIqd: number | null;
  stockQuantity: number;
  /** The default option first. `costIqd` is absent for whoever may not see costs. */
  variants: { id: string; name: string; priceIqd: number; costIqd?: number | null }[];
};
type VariantStep = { variantId: string; wasIqd: number; toIqd: number };
export type ProductStep = {
  productId: string;
  compareAtPriceIqd: number | null;
  variants: VariantStep[];
};

export const countedProducts = (count: number) =>
  counted(count, {
    one: t("prices.one"),
    two: t("prices.two"),
    few: t("prices.few"),
    many: t("prices.many"),
  });

/** The crossed-out price stays while it is above the new one. */
const crossed = (row: PriceRow, price: number) =>
  row.compareAtPriceIqd !== null && row.compareAtPriceIqd > price ? row.compareAtPriceIqd : null;

export function planChange(rows: PriceRow[], action: PriceAction, value: number) {
  const steps: ProductStep[] = rows.map((row) => ({
    productId: row.id,
    compareAtPriceIqd: crossed(row, priceAfter(row.variants[0].priceIqd, action, value)),
    variants: row.variants.map(({ id, priceIqd }) => ({
      variantId: id,
      wasIqd: priceIqd,
      toIqd: priceAfter(priceIqd, action, value),
    })),
  }));
  const below = ({ variants }: PriceRow, at: number) =>
    variants.some(({ costIqd }, nth) => costIqd != null && steps[at].variants[nth].toIqd < costIqd);
  return {
    steps,
    belowCost: rows.filter(below).length,
    crossedGone: rows.filter((row, at) => row.compareAtPriceIqd && !steps[at].compareAtPriceIqd)
      .length,
  };
}

/** The same steps walked back, with the crossed-out prices there were. */
export const walkBack = (steps: ProductStep[], rows: PriceRow[]): ProductStep[] =>
  steps.map((step, at) => ({
    productId: step.productId,
    compareAtPriceIqd: rows[at].compareAtPriceIqd,
    variants: step.variants.map(({ variantId, wasIqd, toIqd }) => ({
      variantId,
      wasIqd: toIqd,
      toIqd: wasIqd,
    })),
  }));
