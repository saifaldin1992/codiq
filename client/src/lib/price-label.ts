/**
 * The price a storefront card shows — and the one number format every storefront screen uses.
 * Pure (no network, no React), so it is tested directly (review batch 2, م-٢).
 */
import type { StorefrontProduct } from "./storefront-api";
import { LOCALE } from "@/lib/locale";

export const formatIqd = new Intl.NumberFormat(LOCALE);

export function priceLabel(
  product: Pick<StorefrontProduct, "priceIqd" | "minPriceIqd" | "maxPriceIqd">
) {
  if (
    typeof product.minPriceIqd === "number" &&
    typeof product.maxPriceIqd === "number" &&
    product.minPriceIqd !== product.maxPriceIqd
  ) {
    return `${formatIqd.format(product.minPriceIqd)}–${formatIqd.format(product.maxPriceIqd)}`;
  }
  // The variants' LIVE price when the list carries it — during an hourly deal that is the
  // price at checkout, not the stored one (م-٢). An older payload without it: the stored price.
  return formatIqd.format(product.minPriceIqd ?? product.priceIqd);
}

/**
 * ك-1: the crossed «قبل» price and the percent off — only while the merchant's
 * before-price (or, ك-4, the list price a sale lowers) is above what the shopper pays now,
 * and only on a single price (a «من–إلى» range has no one figure to compare).
 */
export function discountOf(
  product: Pick<
    StorefrontProduct,
    "priceIqd" | "minPriceIqd" | "maxPriceIqd" | "compareAtPriceIqd" | "listPriceIqd"
  >
): { beforeIqd: number; percentOff: number } | null {
  const now = product.minPriceIqd ?? product.priceIqd;
  if (typeof product.maxPriceIqd === "number" && product.maxPriceIqd !== now) return null;
  // ك-4: a running sale's list price counts as «قبل» too — whichever is higher.
  const before = Math.max(product.compareAtPriceIqd ?? 0, product.listPriceIqd ?? 0);
  if (before <= now) return null;
  const percentOff = Math.round((1 - now / before) * 100);
  return percentOff >= 1 ? { beforeIqd: before, percentOff } : null;
}
