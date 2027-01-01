/**
 * ق-557 — what an option sells at, worked out where there may be no connection: the till, and the
 * form of a manual order. The server sends each product's cuts, the ones that run and the ones to
 * come (services/price-cuts.ts); the rule is codiq_live_price()'s: the largest that runs, never
 * two, and the price goes down to the dinar. `product-sale:test` holds the two equal.
 */
export type PriceCut = { percent: number; startsAt: string; endsAt: string };

export function livePriceIqd(priceIqd: number, cuts: PriceCut[] = [], at = Date.now()) {
  const runs = (cut: PriceCut) => Date.parse(cut.startsAt) <= at && Date.parse(cut.endsAt) > at;
  const percent = Math.max(0, ...cuts.filter(runs).map((cut) => cut.percent));
  return priceIqd - Math.ceil((priceIqd * percent) / 100);
}
