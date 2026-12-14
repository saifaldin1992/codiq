/**
 * Ideas study ك-5 — «توصيل مجاني» on a product is a promise the checkout keeps. The fee falls
 * only when every product in the order carries the tag (ق-298): one ordinary product beside it
 * and the whole fee is paid. One rule, read by the checkout that charges and the screens that
 * quote, so the number before payment is the number charged.
 */
const FREE_DELIVERY_TAG = "free_delivery";

export const hasFreeDelivery = (tags: readonly string[] | null | undefined) =>
  Boolean(tags?.includes(FREE_DELIVERY_TAG));

/** A storefront cart line, as the rule reads it. */
export const freeLine = (item: { product?: { freeDelivery?: boolean } | null }) => ({
  freeDelivery: item.product?.freeDelivery === true,
});

/** True when there is at least one line and every line ships free. */
export const shipsFree = (lines: ReadonlyArray<{ freeDelivery: boolean }>) =>
  lines.length > 0 && lines.every((line) => line.freeDelivery);
