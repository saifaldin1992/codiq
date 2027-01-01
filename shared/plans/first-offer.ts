/**
 * ق-561 — the offer for the first hundred merchants who pay: after the free month «باقة 45» costs
 * 22,500 a month for two months, then its own price. A year paid at once has its own free months
 * and is not in it. The screens and the payments read the numbers here.
 */
export const FIRST_OFFER = {
  planCode: "growth",
  seats: 100,
  months: 2,
  monthlyPriceIqd: 22_500,
} as const;

/** What a merchant is shown of it, and the owner of him. */
export interface FirstOfferView {
  /** `open`: his to take, until the day in `until`; `held`: his price until that day. */
  state: "open" | "held";
  until: string;
  monthlyPriceIqd: number;
  /** The plan's own price, which follows. */
  thenIqd: number;
  months: number;
  seatsLeft: number;
}
