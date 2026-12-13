/**
 * Ideas study ك-4 — a product's scheduled sale as every payload reads it: the merchant's
 * editor, the storefront's list and product page. The price itself is codiq_live_price()'s.
 */
export type SaleColumns = {
  salePercent: number | null;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
};

/** The product's sale as the editor and the storefront read it, or `null` for none. */
export function salePayload(product: SaleColumns) {
  if (product.salePercent === null || !product.saleStartsAt || !product.saleEndsAt) return null;
  return {
    percent: product.salePercent,
    startsAt: product.saleStartsAt,
    endsAt: product.saleEndsAt,
  };
}

/** When the sale runs at `now`, the instant it ends; otherwise `null`. */
export function liveSaleEndsAt(product: SaleColumns, now = new Date()): Date | null {
  const sale = salePayload(product);
  return sale && sale.startsAt <= now && sale.endsAt > now ? sale.endsAt : null;
}
