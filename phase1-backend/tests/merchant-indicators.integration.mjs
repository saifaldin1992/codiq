/**
 * Ideas study ج-3 — the home page's indicators beside the period before, on orders placed at
 * known times:
 *
 *   realised = completed; upcoming = still on the way; the average basket over real orders
 *   (cancelled/rejected out); delivery hours from placing to the first «completed» event; a NEW
 *   customer's first real order is inside the window, a RETURNING one had a real order before;
 *   a customer whose only order was cancelled is neither; counter (POS) sales are out; and the
 *   previous window is the one of equal length ending where this one starts.
 *
 *   Late (owner decision 2026-12-14): a real order not completed within 3 days of placing in
 *   Baghdad, 5 elsewhere — the merchant edits both. The rate is over the orders already due:
 *   completed ones, and open ones whose deadline has passed.
 *
 * Run: pnpm merchant-indicators:test
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `mind-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "merchant-indicators-test-secret-only-not-for-production"
);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.now();
const ago = (ms) => new Date(now - ms);

try {
  const email = `${testId}@codiq.test`;
  const password = "IndicatorsPass!2026";
  const registered = await registerMerchantDirect({
    ownerName: "تاجر المؤشّرات",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    email,
    password,
    businessName: "متجر المؤشّرات",
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: registered.payload.account.id,
      name: "متجر المؤشّرات",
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

  const customer = (name) =>
    prisma.customer.create({ data: { storeId: store.id, fullName: name, isGuest: true } });
  const [c1, c2, c3, c4] = await Promise.all(
    ["عائد", "جديد", "ملغى فقط", "جديد ثانٍ"].map(customer)
  );
  let seq = 0;
  /** An order placed `placedAgo` ago; `doneAfter` puts its «completed» event that much later. */
  const order = async (who, totalIqd, status, placedAgo, { doneAfter, source, gov } = {}) => {
    seq += 1;
    const created = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber: `${testId}-${seq}`,
        status,
        source: source ?? "storefront",
        customerName: "زبون",
        customerId: who?.id ?? null,
        subtotalIqd: totalIqd,
        totalIqd,
        shippingGovernorate: gov ?? null,
        createdAt: ago(placedAgo),
      },
    });
    if (doneAfter)
      await prisma.orderStatusEvent.create({
        data: {
          storeId: store.id,
          orderId: created.id,
          fromStatus: "out_for_delivery",
          toStatus: "completed",
          actorKind: "merchant",
          createdAt: new Date(now - placedAgo + doneAfter),
        },
      });
  };

  // the window: the last 7 days. Inside it —
  await order(c1, 10000, "completed", 2 * DAY, { doneAfter: 24 * HOUR });
  await order(c2, 20000, "completed", 3 * DAY, { doneAfter: 48 * HOUR });
  await order(c2, 5000, "out_for_delivery", 1 * DAY);
  await order(c3, 7000, "cancelled", 1 * DAY);
  await order(c4, 3000, "new", 2 * HOUR);
  await order(null, 99999, "completed", 1 * DAY, { source: "pos" });
  // the previous window: 7 to 14 days ago
  await order(c1, 8000, "completed", 10 * DAY, { doneAfter: 12 * HOUR });
  await order(c1, 1000, "rejected", 9 * DAY);

  const from = ago(7 * DAY).toISOString();
  const to = new Date(now).toISOString();
  const answer = await request(
    `/merchant/stores/${testId}/dashboard/indicators?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    { token }
  );
  assert.equal(answer.status, 200, JSON.stringify(answer.payload));
  const { indicators } = answer.payload;
  assert.equal(indicators.previousPeriod.to, from, "the previous window ends where this starts");
  assert.equal(indicators.previousPeriod.from, ago(14 * DAY).toISOString());
  assert.deepEqual(indicators.current, {
    realisedIqd: 30000,
    realisedOrders: 2,
    upcomingIqd: 8000,
    upcomingOrders: 2,
    averageBasketIqd: 9500, // (10 000 + 20 000 + 5 000 + 3 000) / 4 — the cancelled one is out
    deliveryHours: 36, // (24 + 48) / 2
    newCustomers: 2, // c2 and c4; c3 only cancelled
    returningCustomers: 1, // c1 bought 10 days ago
    lateOrders: 0,
    dueOrders: 2, // the two completed; the open ones are not yet past 5 days
    latePercent: 0,
  });
  assert.deepEqual(indicators.previous, {
    realisedIqd: 8000,
    realisedOrders: 1,
    upcomingIqd: 0,
    upcomingOrders: 0,
    averageBasketIqd: 8000, // the rejected order is not a sale
    deliveryHours: 12,
    newCustomers: 1,
    returningCustomers: 0,
    lateOrders: 0,
    dueOrders: 1,
    latePercent: 0,
  });

  // an empty window says «no figure», not zero, where a zero would be a lie
  const empty = await request(
    `/merchant/stores/${testId}/dashboard/indicators?from=${encodeURIComponent(ago(60 * DAY).toISOString())}&to=${encodeURIComponent(ago(50 * DAY).toISOString())}`,
    { token }
  );
  assert.equal(empty.status, 200, JSON.stringify(empty.payload));
  assert.equal(empty.payload.indicators.current.averageBasketIqd, null);
  assert.equal(empty.payload.indicators.current.deliveryHours, null);
  assert.equal(empty.payload.indicators.current.realisedIqd, 0);

  // ---------- late orders, 20 to 40 days ago ----------
  const lateWindow = `from=${encodeURIComponent(ago(40 * DAY).toISOString())}&to=${encodeURIComponent(ago(20 * DAY).toISOString())}`;
  await order(c1, 1000, "completed", 30 * DAY, { doneAfter: 4 * DAY, gov: "Baghdad" }); // late
  await order(c1, 1000, "completed", 31 * DAY, { doneAfter: 4 * DAY, gov: "Basra" }); // on time
  await order(c2, 1000, "processing", 32 * DAY, { gov: "Basra" }); // open past 5 days: late
  await order(c2, 1000, "cancelled", 33 * DAY, { gov: "Basra" }); // not a sale
  const late = async () => {
    const got = await request(`/merchant/stores/${testId}/dashboard/indicators?${lateWindow}`, {
      token,
    });
    assert.equal(got.status, 200, JSON.stringify(got.payload));
    const { lateOrders, dueOrders, latePercent } = got.payload.indicators.current;
    return { lateOrders, dueOrders, latePercent };
  };
  assert.deepEqual(await late(), { lateOrders: 2, dueOrders: 3, latePercent: 66.7 });

  const settingsUrl = `/merchant/stores/${testId}/settings/late-orders`;
  const read = await request(settingsUrl, { token });
  assert.equal(read.status, 200, JSON.stringify(read.payload));
  assert.deepEqual(read.payload.lateOrders, { baghdadDays: 3, otherDays: 5 });
  const tooLong = await request(settingsUrl, {
    method: "PUT",
    token,
    body: { baghdadDays: 0, otherDays: 5 },
  });
  assert.equal(tooLong.status, 422, JSON.stringify(tooLong.payload));
  const saved = await request(settingsUrl, {
    method: "PUT",
    token,
    body: { baghdadDays: 5, otherDays: 3 },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.deepEqual(saved.payload.lateOrders, { baghdadDays: 5, otherDays: 3 });
  // Baghdad's 4 days are now on time; Basra's 4 days are now late
  assert.deepEqual(await late(), { lateOrders: 2, dueOrders: 3, latePercent: 66.7 });
  await prisma.store.update({ where: { id: store.id }, data: { lateAfterDaysOther: 10 } });
  assert.deepEqual(await late(), { lateOrders: 1, dueOrders: 3, latePercent: 33.3 });

  console.log(JSON.stringify({ suite: "merchant-indicators", status: "passed", indicators }));
} finally {
  server.close();
  await prisma.$disconnect();
}
