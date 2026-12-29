/**
 * ق-530 — the sizes and colours a merchant picks, and every combination they make. What he writes
 * on one combination (its quantity, its own price, hidden) stays with it while he goes on picking.
 */
import { COLOUR, SIZE, SWATCHES } from "@shared/merchant/product-axes";
import type { ProductVariantRecord } from "@/components/variant-draft";
import { t } from "@/i18n";
import { requireWhole, wholeNumber } from "@/lib/whole-number";

export type Colour = { name: string; swatch: string | null };
/**
 * `held`: the pieces an option already has; they are changed from the stock, not from here.
 * `priceWas`: the price it had when this page opened; left as it is, it is not sent as his.
 */
export type Written = {
  stock?: string;
  price?: string;
  priceWas?: string;
  off?: boolean;
  held?: number;
};
export type Options = { sizes: string[]; colours: Colour[]; written: Record<string, Written> };
export type Row = { key: string; size?: string; colour?: Colour; label: string };

export const NO_OPTIONS: Options = { sizes: [], colours: [], written: {} };
export const COMBINATIONS_MAX = 100;
export const SIZES = ["S", "M", "L", "XL", "XXL"];

/** The colours offered at a press; one written by hand has no dot of its own. */
export const colours = (): Colour[] => [
  { name: t("options.black"), swatch: SWATCHES.black },
  { name: t("options.white"), swatch: SWATCHES.white },
  { name: t("options.navy"), swatch: SWATCHES.navy },
  { name: t("options.red"), swatch: SWATCHES.red },
  { name: t("options.olive"), swatch: SWATCHES.olive },
  { name: t("options.beige"), swatch: SWATCHES.beige },
];

const rowOf = (size?: string, colour?: Colour): Row => ({
  key: JSON.stringify([size ?? null, colour?.name ?? null]),
  size,
  colour,
  label:
    size && colour
      ? t("options.both", { size, colour: colour.name })
      : (size ?? colour?.name ?? ""),
});

export function rowsOf({ sizes, colours: picked }: Options): Row[] {
  if (!sizes.length) return picked.map((colour) => rowOf(undefined, colour));
  if (!picked.length) return sizes.map((size) => rowOf(size));
  return sizes.flatMap((size) => picked.map((colour) => rowOf(size, colour)));
}

export const shownRows = (options: Options) =>
  rowsOf(options).filter((row) => !options.written[row.key]?.off);

export const piecesOf = (options: Options) =>
  shownRows(options).reduce(
    (sum, { key }) => sum + (wholeNumber(options.written[key]?.stock ?? "") ?? 0),
    0
  );

/** The options a saved product has, picked again; one written by hand with other words is left. */
export function optionsFrom(variants: ProductVariantRecord[]): Options {
  const options: Options = { sizes: [], colours: [], written: {} };
  for (const variant of variants) {
    const named = Object.keys(variant.options ?? {});
    if (!named.length || named.some((name) => name !== SIZE && name !== COLOUR)) continue;
    const size = variant.options[SIZE] as string | undefined;
    const name = variant.options[COLOUR] as string | undefined;
    const colour = name ? { name, swatch: variant.swatch } : undefined;
    if (size && !options.sizes.includes(size)) options.sizes.push(size);
    if (colour && !options.colours.some((other) => other.name === name))
      options.colours.push(colour);
    const price = String(variant.priceIqd);
    options.written[rowOf(size, colour).key] = {
      held: variant.stockQuantity,
      ...{ price, priceWas: price },
      off: !variant.isActive,
    };
  }
  return options;
}

/** The request; a box left empty is no pieces, and the product's own price. */
export function combinationsBody(options: Options, priceIqd: number) {
  return rowsOf(options).map(({ key, size, colour, label }) => {
    const { stock, price, priceWas, off } = options.written[key] ?? {};
    return {
      size,
      colour: colour?.name,
      swatch: colour?.swatch,
      priceIqd: price?.trim() ? requireWhole(price, `${t("options.price")} ${label}`) : priceIqd,
      keepPrice: priceWas !== undefined && price === priceWas,
      stockQuantity: stock?.trim() ? requireWhole(stock, `${t("options.stock")} ${label}`) : 0,
      isActive: !off,
    };
  });
}
