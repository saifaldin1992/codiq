/**
 * Review batch 2, م-٢ — the storefront card shows the price the shopper will PAY.
 *
 * The list's `priceIqd` is the product's stored price; `minPriceIqd`/`maxPriceIqd`
 * are its variants' LIVE prices (an hourly deal lowers them while it runs). A card
 * whose variants all cost the same printed the stored price — 100,000 on the card,
 * 80,000 at checkout during the deal — so the shopper never saw the deal.
 */
import assert from "node:assert/strict";

const { priceLabel, discountOf, formatIqd } = await import("../../client/src/lib/price-label.ts");
const iqd = (n) => formatIqd.format(n);

// One variant, an hourly deal running: live 80,000, stored 100,000.
assert.equal(priceLabel({ priceIqd: 100_000, minPriceIqd: 80_000, maxPriceIqd: 80_000 }), iqd(80_000), "the deal price, not the stored one");
// Several variants, different live prices: the range, as before.
assert.equal(priceLabel({ priceIqd: 100_000, minPriceIqd: 80_000, maxPriceIqd: 120_000 }), `${iqd(80_000)}–${iqd(120_000)}`);
// No deal: live = stored.
assert.equal(priceLabel({ priceIqd: 50_000, minPriceIqd: 50_000, maxPriceIqd: 50_000 }), iqd(50_000));
// An older payload without live prices: the stored price, as before.
assert.equal(priceLabel({ priceIqd: 50_000 }), iqd(50_000));

// ك-1: the crossed «قبل» price and the percent off.
assert.deepEqual(
  discountOf({ priceIqd: 1_500_000, minPriceIqd: 1_500_000, maxPriceIqd: 1_500_000, compareAtPriceIqd: 1_800_000 }),
  { beforeIqd: 1_800_000, percentOff: 17 }
);
// An hourly deal lowers the live price further: the percent is off what the shopper pays.
assert.equal(discountOf({ priceIqd: 100_000, minPriceIqd: 80_000, maxPriceIqd: 80_000, compareAtPriceIqd: 100_000 }).percentOff, 20);
assert.equal(discountOf({ priceIqd: 50_000, compareAtPriceIqd: null }), null, "no before-price, no badge");
assert.equal(discountOf({ priceIqd: 50_000, compareAtPriceIqd: 40_000 }), null, "a lower «before» is no discount");
assert.equal(discountOf({ priceIqd: 80_000, minPriceIqd: 80_000, maxPriceIqd: 120_000, compareAtPriceIqd: 150_000 }), null, "a range has no single figure");
assert.equal(discountOf({ priceIqd: 99_900, compareAtPriceIqd: 100_000 }), null, "under half a percent rounds to no badge");

// ك-4: a running sale's list price is the «قبل» too — the higher of it and the merchant's own.
assert.equal(discountOf({ priceIqd: 25_000, minPriceIqd: 20_000, maxPriceIqd: 20_000, listPriceIqd: 25_000 }).beforeIqd, 25_000);
assert.equal(discountOf({ priceIqd: 25_000, minPriceIqd: 20_000, maxPriceIqd: 20_000, listPriceIqd: 25_000, compareAtPriceIqd: 30_000 }).percentOff, 33);
console.log(JSON.stringify({ suite: "price-label", status: "passed" }));
