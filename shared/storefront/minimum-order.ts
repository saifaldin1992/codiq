/**
 * ق-526 — the least an order may come to. One rule for the checkout that refuses and the screens
 * that say it first: the goods after the store's own discounts, as free delivery counts them.
 */
export const leftToMinimum = (goodsIqd: number, minimumIqd: number | null | undefined) =>
  Math.max(0, (minimumIqd ?? 0) - goodsIqd);
