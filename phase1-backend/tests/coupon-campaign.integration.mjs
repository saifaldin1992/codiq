/**
 * Ideas study ع-6 — an optional «campaign» tag on a store coupon, for the usage report only
 * (owner decision 2026-12-14). It is trimmed, an empty one clears it, it never changes what a
 * coupon does at checkout, and the coupons-usage report adds the totals per campaign over the
 * redemptions that still count (cancelled and rejected orders out, as everywhere else).
 *
 * Run: pnpm coupon-campaign:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `cpcamp-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "coupon-campaign-test-secret-only-not-for-production"
);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96478${String(Date.now()).slice(-8)}`,
    password: "CouponCampaign!2026",
  });
  const call = (path, method = "GET", body) =>
    request(`/merchant/stores/${store.slug}${path}`, {
      method,
      token: store.token,
      ...(body ? { body } : {}),
    });
  const create = async (code, campaignTag) => {
    const answer = await call("/marketing/coupons", "POST", {
      code,
      kind: "fixed",
      amountOffIqd: 1000,
      ...(campaignTag === undefined ? {} : { campaignTag }),
    });
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
    return answer.payload.coupon;
  };

  const ramadanA = await create("RAM1", "  رمضان ");
  assert.equal(ramadanA.campaignTag, "رمضان", "the tag is trimmed");
  const ramadanB = await create("RAM2", "رمضان");
  const friday = await create("FRI", "الجمعة البيضاء");
  const plain = await create("PLAIN");
  assert.equal(plain.campaignTag, null, "no tag is null");

  const tooLong = await call("/marketing/coupons", "POST", {
    code: "LONG",
    kind: "fixed",
    amountOffIqd: 1000,
    campaignTag: "ح".repeat(41),
  });
  assert.equal(tooLong.status, 422, JSON.stringify(tooLong.payload));

  const cleared = await call(`/marketing/coupons/${ramadanB.id}`, "PATCH", { campaignTag: "" });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.coupon.campaignTag, null, "an empty tag clears it");
  const kept = await call(`/marketing/coupons/${ramadanB.id}`, "PATCH", { minSubtotalIqd: 0 });
  assert.equal(kept.payload.coupon.campaignTag, null, "a PATCH without the tag leaves it");
  const back = await call(`/marketing/coupons/${ramadanB.id}`, "PATCH", { campaignTag: "رمضان" });
  assert.equal(back.payload.coupon.campaignTag, "رمضان");

  const shopper = await prisma.customer.create({
    data: { storeId: store.id, fullName: "زبون الحملة", isGuest: true },
  });
  const makeOrder = storeOrderMaker(prisma, store.id, `${testId}-o`);
  const redeem = async (coupon, discountIqd, status = "completed", waivedDeliveryFeeIqd = 0) => {
    const order = await makeOrder({ customerId: shopper.id, status });
    await prisma.couponRedemption.create({
      data: {
        storeId: store.id,
        couponId: coupon.id,
        orderId: order.id,
        customerId: shopper.id,
        discountIqd,
        waivedDeliveryFeeIqd,
      },
    });
  };
  await redeem(ramadanA, 1000);
  await redeem(ramadanA, 1000, "cancelled"); // does not count
  await redeem(ramadanB, 1000, "new", 2500);
  await redeem(friday, 1000);
  await redeem(plain, 1000);

  const usage = await call("/marketing/analytics/coupons");
  assert.equal(usage.status, 200, JSON.stringify(usage.payload));
  const row = usage.payload.coupons.find((coupon) => coupon.code === "RAM1");
  assert.equal(row.campaignTag, "رمضان");
  assert.deepEqual(usage.payload.campaigns, [
    {
      campaignTag: "رمضان",
      coupons: 2,
      consumingUses: 2,
      discountIqd: 2000,
      waivedDeliveryFeeIqd: 2500,
    },
    {
      campaignTag: "الجمعة البيضاء",
      coupons: 1,
      consumingUses: 1,
      discountIqd: 1000,
      waivedDeliveryFeeIqd: 0,
    },
  ]);
  console.log(JSON.stringify({ suite: "coupon-campaign", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
