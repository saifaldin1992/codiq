/**
 * Ideas study ع-6 — the coupon list in tabs. Every coupon is in exactly ONE state, the state is
 * what the coupon does at checkout right now, and `?state=` keeps exactly that state:
 *
 *   expired    the window ended — even when it was also paused or used up;
 *   exhausted  live uses reached the cap. A cancelled order's redemption does NOT count, exactly
 *              as the checkout counts (so a coupon whose only use was cancelled is still active);
 *   paused     switched off by the merchant;
 *   scheduled  the window has not opened;
 *   active     a shopper can use it now.
 *
 * Also: the list without `state` is unchanged (every live coupon), an unknown state is refused,
 * and editing the cap moves the coupon between tabs at once.
 *
 * Run: pnpm coupon-states:test
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `cst-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "coupon-states-test-secret-only-not-for-production"
);
const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString();

try {
  const email = `${testId}@codiq.test`;
  const password = "CouponStatesPass!2026";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر الكوبونات",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    email,
    password,
    businessName: "متجر تبويبات الكوبونات",
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: registered.payload.account.id,
      name: "متجر الكوبونات",
      slug: testId,
      defaultSubdomain: testId,
    },
  });
  const login = await request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: email, password },
  });
  assert.equal(login.status, 200, JSON.stringify(login.payload));
  const token = login.payload.accessToken;
  const base = `/merchant/stores/${testId}/marketing/coupons`;

  const make = async (code, extra = {}) => {
    const created = await request(base, {
      method: "POST",
      token,
      body: { code, kind: "percent", percentOff: 10, ...extra },
    });
    assert.equal(created.status, 201, `${code}: ${JSON.stringify(created.payload)}`);
    return created.payload.coupon;
  };
  const customer = await prisma.customer.create({
    data: { storeId: store.id, fullName: "زبون التبويبات", isGuest: true },
  });
  let orderSeq = 0;
  /** One redemption of `coupon` on an order in `status` — what a checkout leaves behind. */
  const redeem = async (coupon, status) => {
    orderSeq += 1;
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: `${testId}-${orderSeq}`,
        status,
        customerName: "زبون التبويبات",
        subtotalIqd: 1000,
        totalIqd: 1000,
        customerId: customer.id,
      },
    });
    await prisma.couponRedemption.create({
      data: { storeId: store.id, couponId: coupon.id, orderId: order.id, customerId: customer.id },
    });
  };

  await make("LIVE10");
  await make("SOON10", { startsAt: iso(3) });
  await make("OFF10", { isActive: false });
  await make("OLD10", { startsAt: iso(-10), endsAt: iso(-1) });
  const exhausted = await make("USED10", { maxUsesTotal: 1 });
  await redeem(exhausted, "completed");
  const cancelledUse = await make("BACK10", { maxUsesTotal: 1 });
  await redeem(cancelledUse, "cancelled");
  // precedence: an expired coupon is expired, whatever else is true of it
  await make("GONE10", {
    startsAt: iso(-10),
    endsAt: iso(-1),
    isActive: false,
  });

  const list = async (state) => {
    const response = await request(state ? `${base}?state=${state}` : base, { token });
    assert.equal(response.status, 200, `${state}: ${JSON.stringify(response.payload)}`);
    return response.payload.coupons;
  };
  const codes = (coupons) => coupons.map((coupon) => coupon.code).sort();

  // ── the whole list, unchanged, now says each coupon's state ──────────────
  const all = await list();
  assert.equal(all.length, 7, "without `state` the list is every live coupon, as before");
  const stateOf = Object.fromEntries(all.map((coupon) => [coupon.code, coupon.state]));
  assert.deepEqual(stateOf, {
    LIVE10: "active",
    SOON10: "scheduled",
    OFF10: "paused",
    OLD10: "expired",
    USED10: "exhausted",
    BACK10: "active",
    GONE10: "expired",
  });

  // ── each tab keeps exactly its state ─────────────────────────────────────
  assert.deepEqual(codes(await list("active")), ["BACK10", "LIVE10"]);
  assert.deepEqual(codes(await list("scheduled")), ["SOON10"]);
  assert.deepEqual(codes(await list("paused")), ["OFF10"]);
  assert.deepEqual(codes(await list("expired")), ["GONE10", "OLD10"]);
  assert.deepEqual(codes(await list("exhausted")), ["USED10"]);

  // ── an unknown state is refused at the edge ──────────────────────────────
  const bad = await request(`${base}?state=sleeping`, { token });
  assert.equal(bad.status, 422, JSON.stringify(bad.payload));
  assert.equal(bad.payload.error.code, "VALIDATION_FAILED");

  // ── raising the cap moves the coupon back to «active» at once ────────────
  const raised = await request(`${base}/${exhausted.id}`, {
    method: "PATCH",
    token,
    body: { maxUsesTotal: 2 },
  });
  assert.equal(raised.status, 200, JSON.stringify(raised.payload));
  assert.equal(raised.payload.coupon.state, "active", "the edit answers with the new state");
  assert.deepEqual(codes(await list("exhausted")), []);
  assert.deepEqual(codes(await list("active")), ["BACK10", "LIVE10", "USED10"]);

  // ── paging inside a tab still pages ──────────────────────────────────────
  const firstPage = await request(`${base}?state=active&limit=2`, { token });
  assert.equal(firstPage.status, 200, JSON.stringify(firstPage.payload));
  assert.equal(firstPage.payload.coupons.length, 2);
  assert.ok(firstPage.payload.nextCursor, "a third active coupon is on the next page");
  const secondPage = await request(
    `${base}?state=active&limit=2&cursor=${encodeURIComponent(firstPage.payload.nextCursor)}`,
    { token }
  );
  assert.equal(secondPage.status, 200, JSON.stringify(secondPage.payload));
  assert.equal(secondPage.payload.coupons.length, 1);
  assert.equal(secondPage.payload.nextCursor, null);

  console.log(JSON.stringify({ ok: true, states: stateOf }, null, 2));
} finally {
  server.close();
  await prisma.$disconnect();
}
