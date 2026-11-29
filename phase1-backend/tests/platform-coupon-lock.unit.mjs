/**
 * Review batch 14 — a market coupon at a checkout with no market account says so, in its own code.
 *
 * PLATFORM_COUPON_NOT_HELD meant both «this coupon is not in your coupons» and «market coupons
 * are for market accounts only»; a client translating by code showed one of them wrongly. The
 * second path had no test at all.
 */
import assert from "node:assert/strict";

process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
const { lockPlatformCouponForCheckout } = await import(
  "../src/services/platform-rewards.service.ts"
);

const untouched = new Proxy({}, { get: () => assert.fail("no query before the refusal") });
await assert.rejects(
  lockPlatformCouponForCheckout(untouched, {
    walletId: "00000000-0000-4000-8000-000000000001",
    shopperId: null,
    storeId: "00000000-0000-4000-8000-000000000002",
    baseIqd: 10_000,
    now: new Date(),
  }),
  (error) => {
    assert.equal(error.status, 422);
    assert.equal(error.code, "PLATFORM_COUPON_ACCOUNT_ONLY");
    assert.equal(error.message, "كوبونات السوق لحسابات السوق فقط.");
    return true;
  }
);

// …and a coupon the shopper does not hold keeps its own code
const empty = { $queryRaw: async () => [] };
await assert.rejects(
  lockPlatformCouponForCheckout(empty, {
    walletId: "00000000-0000-4000-8000-000000000001",
    shopperId: "00000000-0000-4000-8000-000000000003",
    storeId: "00000000-0000-4000-8000-000000000002",
    baseIqd: 10_000,
    now: new Date(),
  }),
  { status: 404, code: "PLATFORM_COUPON_NOT_HELD" }
);

console.log(JSON.stringify({ suite: "platform-coupon-lock", status: "passed" }));
