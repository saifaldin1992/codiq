/**
 * When an order pays no delivery fee. One rule, read by the checkout that charges and the screens
 * that quote, so the number before payment is the number charged. Either of two is enough (ق-524):
 *
 *  · every product in the order carries «توصيل مجاني» (ك-5) — one ordinary product beside it and
 *    the tag frees nothing (ق-298);
 *  · its goods reach the amount the merchant set, counted after the store's own discounts (the
 *    coupon and the bundles). Points and the market's coupon are how he pays, not a lower price.
 */
const FREE_DELIVERY_TAG = "free_delivery";

export const hasFreeDelivery = (tags: readonly string[] | null | undefined) =>
  Boolean(tags?.includes(FREE_DELIVERY_TAG));

/** A storefront cart line, as the rule reads it. */
export const freeLine = (item: { product?: { freeDelivery?: boolean } | null }) => ({
  freeDelivery: item.product?.freeDelivery === true,
});

/** True when there is at least one line and every line ships free. */
const shipsFree = (lines: ReadonlyArray<{ freeDelivery: boolean }>) =>
  lines.length > 0 && lines.every((line) => line.freeDelivery);

/** What the goods lack to reach the merchant's amount: 0 once there, null when he set none. */
export const leftToFree = (goodsIqd: number, fromIqd: number | null | undefined) =>
  fromIqd ? Math.max(0, fromIqd - goodsIqd) : null;

export const deliversFree = (
  lines: ReadonlyArray<{ freeDelivery: boolean }>,
  goodsIqd: number,
  fromIqd: number | null | undefined
) => shipsFree(lines) || leftToFree(goodsIqd, fromIqd) === 0;
