/**
 * ت-2 — activity segments, as the owner approved them on 2026-12-14:
 * active = an order within 90 days, at_risk = the last order 90–180 days ago,
 * inactive = the last order more than 180 days ago. A cancelled or rejected
 * order is not a purchase, so it never makes a shopper active.
 * ع-10: each row also says when the first purchase was and what a purchase averages.
 *
 * Run: pnpm customer:activity
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";

const testId = `cact-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const { prisma, server, request } = await startTestApi(
  `customer-activity-${testId}-secret-32chars`
);

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${suffix}`,
    password: "CActPass123!",
  });
  const makeOrder = storeOrderMaker(prisma, store.id, `${testId}-o`);
  const shopper = (name, createdDaysAgo) =>
    prisma.customer.create({
      data: {
        storeId: store.id,
        fullName: name,
        isGuest: true,
        createdAt: daysAgo(createdDaysAgo),
      },
    });
  const buys = (customer, days, status = "completed", totalIqd = 5000) =>
    makeOrder({ customerId: customer.id, status, createdAt: daysAgo(days), totalIqd });

  const fresh = await shopper("جديد بلا طلب", 2);
  const active = await shopper("نشط", 400);
  await buys(active, 200);
  await buys(active, 10, "completed", 15000);
  const atRisk = await shopper("معرّض", 400);
  await buys(atRisk, 120);
  const cancelledRecent = await shopper("ألغى مؤخّراً", 400);
  await buys(cancelledRecent, 150);
  await buys(cancelledRecent, 5, "cancelled", 90000);
  const inactive = await shopper("غير نشط", 400);
  await buys(inactive, 200);
  const onlyRejected = await shopper("مرفوض فقط", 400);
  await buys(onlyRejected, 3, "rejected");

  const directory = `/merchant/stores/${store.slug}/customers`;
  const names = async (segment) => {
    const answer = await request(`${directory}?segment=${segment}`, { token: store.token });
    assert.equal(answer.status, 200, `${segment}: ${JSON.stringify(answer.payload)}`);
    return answer.payload.customers.map((row) => row.fullName).sort();
  };
  assert.deepEqual(await names("active"), [active.fullName]);
  assert.deepEqual(await names("at_risk"), [cancelledRecent.fullName, atRisk.fullName].sort());
  assert.deepEqual(await names("inactive"), [inactive.fullName]);
  assert.deepEqual(await names("prospect"), [fresh.fullName, onlyRejected.fullName].sort());
  assert.deepEqual(await names("new"), [fresh.fullName]);

  const all = await request(directory, { token: store.token });
  const byName = new Map(all.payload.customers.map((row) => [row.fullName, row]));
  const expected = [
    [fresh, "prospect"],
    [active, "active"],
    [atRisk, "at_risk"],
    [cancelledRecent, "at_risk"],
    [inactive, "inactive"],
    [onlyRejected, "prospect"],
  ];
  for (const [customer, activity] of expected) {
    assert.equal(byName.get(customer.fullName).activity, activity, customer.fullName);
  }
  const last = new Date(byName.get(active.fullName).lastOrderAt).getTime();
  assert.ok(Math.abs(last - daysAgo(10).getTime()) < 60_000, "lastOrderAt is the newest purchase");
  assert.equal(byName.get(fresh.fullName).lastOrderAt, null);
  assert.equal(byName.get(cancelledRecent.fullName).ordersCount, 2, "the count stays every order");

  // ع-10: the first purchase and the average purchase — cancelled and rejected orders are no
  // purchase, so they move neither; a shopper with no purchase has neither.
  const first = new Date(byName.get(active.fullName).firstOrderAt).getTime();
  assert.ok(
    Math.abs(first - daysAgo(200).getTime()) < 60_000,
    "firstOrderAt is the oldest purchase"
  );
  assert.equal(byName.get(active.fullName).averageOrderIqd, 10000, "(5000 + 15000) / 2");
  assert.equal(
    byName.get(cancelledRecent.fullName).averageOrderIqd,
    5000,
    "the cancelled one is out"
  );
  assert.equal(byName.get(onlyRejected.fullName).firstOrderAt, null);
  assert.equal(byName.get(onlyRejected.fullName).averageOrderIqd, null);
  assert.equal(byName.get(fresh.fullName).averageOrderIqd, null);

  const bad = await request(`${directory}?segment=lapsed`, { token: store.token });
  assert.equal(bad.status, 422);
  assert.equal(bad.payload.error.code, "INVALID_CUSTOMER_SEGMENT");

  const analytics = `/merchant/stores/${store.slug}/marketing/analytics/customers`;
  const counts = await request(analytics, { token: store.token });
  assert.equal(counts.status, 200, JSON.stringify(counts.payload));
  assert.deepEqual(counts.payload.customers, {
    totalCustomers: 6,
    newCustomers: 1,
    activeCustomers: 1,
    atRiskCustomers: 2,
    inactiveCustomers: 1,
    prospectCustomers: 2,
  });
  console.log("customer activity segments: ok");
} finally {
  server.close();
  await prisma.$disconnect();
}
