/**
 * ق-350 — the minimum subtotal is inclusive: a cart worth exactly the minimum qualifies (the
 * refusal says «أقل من الحد الأدنى»); no suite tried the boundary, so «<=» passed them all.
 *
 * And a percent coupon's discount is floor(subtotal × percent / 100), the approved rule
 * (coupon.service.ts, decision §8.3): a fraction of a dinar stays with the merchant. Every suite
 * used subtotals where the product divides evenly, so rounding up instead passed them all.
 */
import assert from "node:assert/strict";

process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
const { computeCouponDiscount } = await import("../src/services/coupon.service.ts");

const coupon = (percentOff) => ({
  kind: "percent",
  percentOff,
  amountOffIqd: null,
  minSubtotalIqd: 0,
});

assert.equal(computeCouponDiscount(coupon(33), 1001).discountIqd, 330, "330.33 rounds down");
assert.equal(computeCouponDiscount(coupon(15), 999).discountIqd, 149, "149.85 rounds down");
assert.equal(
  computeCouponDiscount(coupon(10), 25000).discountIqd,
  2500,
  "an even product is exact"
);
assert.equal(computeCouponDiscount(coupon(100), 7).discountIqd, 7, "100% is the whole subtotal");
assert.equal(computeCouponDiscount(coupon(1), 99).discountIqd, 0, "under one dinar is nothing");
const floor = { ...coupon(10), minSubtotalIqd: 5000 };
assert.equal(computeCouponDiscount(floor, 5000).discountIqd, 500, "exactly the minimum qualifies");
assert.throws(
  () => computeCouponDiscount(floor, 4999),
  (error) => error.code === "COUPON_MIN_SUBTOTAL_NOT_MET",
  "one dinar under the minimum is refused"
);
console.log("coupon-discount.unit: rounds down to the dinar; the minimum is inclusive");
