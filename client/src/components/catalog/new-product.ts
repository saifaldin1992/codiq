/** ق-478, ق-530 — a new product as it is typed, and the request it becomes. */
import { filledSpecs } from "@shared/merchant/spec-kinds";
import { type AttributeGroup, cleanAttributes } from "@/components/AttributesEditor";
import { t } from "@/i18n";
import { requireWhole, wholeNumber } from "@/lib/whole-number";
import { boxesFor } from "./product-specs";
import type { Category, Product } from "./shared";
import { COMBINATIONS_MAX, NO_OPTIONS, rowsOf, shownRows } from "./options/combinations";

export const EMPTY = {
  sku: "",
  name: "",
  description: "",
  priceIqd: "",
  finalIqd: "",
  costIqd: "",
  stockQuantity: "0",
  lowStockThreshold: "0",
  categoryId: "",
  requiresPrescription: false,
  attributes: [] as AttributeGroup[],
  /** Empty: the kind its category says. */
  specKind: "",
  specs: {} as Record<string, string>,
  seoTitle: "",
  seoDescription: "",
  options: NO_OPTIONS,
};
export type NewProduct = typeof EMPTY;
type Prices = { priceIqd: string; finalIqd: string };

/** What the shopper pays, and the price crossed out before it when there is a discount. */
export function pricesOf({ priceIqd, finalIqd }: Prices, name = t("productForm.price")) {
  const price = requireWhole(priceIqd, name);
  if (!finalIqd.trim()) return { priceIqd: price, compareAtPriceIqd: null };
  const final = requireWhole(finalIqd, t("price.final"));
  if (final >= price) throw new Error(t("price.finalHigh"));
  return { priceIqd: final, compareAtPriceIqd: price };
}

/** A saved product's two prices, as they are written in the boxes. */
export const writtenPrices = (product: Pick<Product, "priceIqd" | "compareAtPriceIqd">) => ({
  priceIqd: String(product.compareAtPriceIqd ?? product.priceIqd),
  finalIqd: product.compareAtPriceIqd ? String(product.priceIqd) : "",
});

/** The same two while they are being typed: nulls until they can be read. */
export function readPrices({ priceIqd, finalIqd }: Prices) {
  const price = wholeNumber(priceIqd);
  const final = wholeNumber(finalIqd);
  const cut = price !== null && final !== null && final < price;
  return {
    now: cut ? final : price,
    before: cut ? price : null,
    percent: cut ? Math.round((1 - final / price) * 100) : 0,
    tooHigh: price !== null && final !== null && final >= price,
  };
}

/** The request; a number box left empty is refused by its name, never sent as zero. */
export function bodyOf(form: NewProduct, categories: Category[]) {
  const { options, finalIqd: _final, costIqd: _cost, specKind: _kind, ...rest } = form;
  const many = rowsOf(options).length;
  if (many > COMBINATIONS_MAX) throw new Error(t("options.tooMany", { max: COMBINATIONS_MAX }));
  if (many && !shownRows(options).length) throw new Error(t("options.noneShown"));
  return {
    ...rest,
    ...pricesOf(form),
    // With sizes or colours the pieces are written on each of them.
    stockQuantity: many ? 0 : requireWhole(form.stockQuantity, t("productForm.stock")),
    lowStockThreshold: requireWhole(form.lowStockThreshold, t("productForm.threshold")),
    categoryId: form.categoryId || null,
    attributes: cleanAttributes(form.attributes),
    specs: filledSpecs(boxesFor(form, categories), form.specs),
  };
}
