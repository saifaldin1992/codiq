/**
 * codiq phase 30 — paying for a plan, the grace week, and the hold (ق-269, ق-272, ق-273).
 *
 *   1. MOVED TO A PAID PLAN WITHOUT PAYING → due now, in grace; the store still sells;
 *   2. MOVED WITH THE PAYMENT IN HAND → a recorded month, due a month out;
 *   3. GRACE OVER → shoppers see maintenance (423) — never told it is billing — while the
 *      merchant's dashboard still answers, and the merchant cannot switch the hold off;
 *   4. THE PASS writes the state and its reason, once, however often it runs;
 *   5. A PAYMENT brings the store back as it was, and extends from the due date or today,
 *      whichever is later;
 *   6. THE FREE PLAN takes no payment; the books are append-only.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startJsonApp } from "./helpers/json-app.mjs";

const testId = `billing-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
process.env.SESSION_JWT_SECRET = "billing-test-secret-only-not-for-production";
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");
const { advanceBillingStates, billingStateAt, BILLING_GRACE_DAYS } =
  await import("../src/services/entitlement/billing.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

const { server, request } = await startJsonApp(createApp, prisma);

const DAY = 86_400_000;
const summary = {};
try {
  // ── the pure rule ──────────────────────────────────────────────────────────
  const now = new Date(Date.now() + 3 * DAY);
  assert.equal(BILLING_GRACE_DAYS, 7, "ق-269: seven days of grace");
  assert.equal(billingStateAt(null, now), "current", "not billed → current");
  assert.equal(billingStateAt(new Date(now.valueOf() + DAY), now), "current");
  assert.equal(billingStateAt(now, now), "current", "due this instant is not yet late");
  assert.equal(billingStateAt(new Date(now.valueOf() - DAY), now), "past_due");
  assert.equal(
    billingStateAt(new Date(now.valueOf() - 7 * DAY), now),
    "past_due",
    "day 7 is grace"
  );
  assert.equal(billingStateAt(new Date(now.valueOf() - 7 * DAY - 1), now), "suspended");

  // ── the owner and two merchants ────────────────────────────────────────────
  const ownerEmail = `${testId}.owner@codiq.test`;
  const ownerPassword = "OwnerPass123!Strong";
  await request("/auth/platform/register", {
    method: "POST",
    body: { email: ownerEmail, password: ownerPassword, displayName: "مالك التحصيل" },
  });
  const ownerToken = (
    await request("/auth/platform/login", {
      method: "POST",
      body: { email: ownerEmail, password: ownerPassword },
    })
  ).payload?.accessToken;
  assert.ok(ownerToken, "the owner signs in");

  const password = "BillingPass123!";
  const makeMerchant = async (tag, phonePrefix) => {
    const registered = await registerMerchantDirect({
      ownerName: "صاحب المتجر",
      businessName: `متجر التحصيل ${tag}`,
      phone: `${phonePrefix}${suffix}`,
      email: `${testId}.${tag}@codiq.test`,
      password,
    });
    assert.equal(registered.status, 201, JSON.stringify(registered.payload));
    const merchantId = registered.payload.account.id;
    const store = await prisma.store.create({
      data: {
        merchantId,
        name: `متجر التحصيل ${tag}`,
        slug: `${testId}-${tag}`,
        defaultSubdomain: `${testId}-${tag}`,
      },
      select: { id: true, slug: true },
    });
    const token = (
      await request("/auth/merchant/login", {
        method: "POST",
        body: { identifier: `${testId}.${tag}@codiq.test`, password },
      })
    ).payload?.accessToken;
    assert.ok(token, `merchant ${tag} signs in`);
    return { merchantId, store, token };
  };
  const late = await makeMerchant("a", "+96477");
  const paid = await makeMerchant("b", "+96478");
  const activeSub = (merchantId) =>
    prisma.merchantSubscription.findFirstOrThrow({
      where: { merchantId, status: "active" },
      orderBy: { startedAt: "desc" },
    });
  const shopperView = (store) => request(`/store/${store.slug}/products`);

  // ── 1. moved without paying ────────────────────────────────────────────────
  const assignLate = await request(`/platform/merchants/${late.merchantId}/subscription`, {
    method: "PUT",
    token: ownerToken,
    body: { planCode: "growth", paymentReceived: false },
  });
  assert.equal(assignLate.status, 200, JSON.stringify(assignLate.payload));
  let lateSub = await activeSub(late.merchantId);
  assert.ok(lateSub.paidThrough, "ق-272: unpaid → due now");
  assert.ok(Math.abs(lateSub.paidThrough.valueOf() - Date.now()) < 60_000, "…due today");
  assert.equal(lateSub.billingState, "past_due", "…and the grace week starts at once");
  assert.equal(
    await prisma.subscriptionEvent.count({
      where: { subscriptionId: lateSub.id, toState: "past_due", reason: "payment_due" },
    }),
    1,
    "the move into grace is recorded with its reason"
  );
  assert.equal((await shopperView(late.store)).status, 200, "ق-269: grace — the store still sells");
  const billingMail = (merchantId, eventType) =>
    prisma.notificationOutbox.findMany({
      where: {
        eventType,
        recipientKind: "account",
        channel: "email",
        payload: { path: ["merchantId"], equals: merchantId },
      },
    });
  const dueMail = await billingMail(late.merchantId, "subscription.past_due");
  assert.equal(dueMail.length, 1, "ق-275: the merchant is emailed that payment is due");
  assert.equal(dueMail[0].recipient, `${testId}.a@codiq.test`, "…at his account address");
  assert.equal(dueMail[0].storeId, null, "…an account message, not a store's");
  const dueText = renderMessage(dueMail[0]);
  assert.match(dueText.subject, /اشتراك/, "the subject names the subscription");
  assert.match(dueText.body, /\d{4}-\d{2}-\d{2}/, "…the body names the date the grace ends");
  assert.match(dueText.body, /يبقى متجرك/, "…and says the store keeps selling meanwhile");
  const lateView = await request("/merchant/subscription", { token: late.token });
  assert.equal(lateView.payload.billing.state, "past_due", "the merchant is told he is late");
  assert.ok(lateView.payload.billing.graceEndsAt, "…and when the grace ends");
  const lateNotices = await request(`/merchant/stores/${late.store.slug}/availability/notices`, {
    token: late.token,
  });
  assert.equal(lateNotices.payload.billing?.state, "past_due", "the dashboard banner hears it too");

  // ── 2. moved with the payment in hand ──────────────────────────────────────
  const assignPaid = await request(`/platform/merchants/${paid.merchantId}/subscription`, {
    method: "PUT",
    token: ownerToken,
    body: { planCode: "growth", paymentReceived: true },
  });
  assert.equal(assignPaid.status, 200, JSON.stringify(assignPaid.payload));
  const paidSub = await activeSub(paid.merchantId);
  assert.equal(paidSub.billingState, "current");
  const paidDays = Math.round((paidSub.paidThrough.valueOf() - Date.now()) / DAY);
  assert.ok(paidDays >= 28 && paidDays <= 31, `ق-272: one month paid (${paidDays} days)`);
  const firstPayment = await prisma.subscriptionPayment.findFirstOrThrow({
    where: { subscriptionId: paidSub.id },
  });
  assert.equal(firstPayment.months, 1);
  assert.equal(firstPayment.amountIqd, 40000, "the amount is the plan's price that day (ق-300)");

  // ── 3. grace over ──────────────────────────────────────────────────────────
  const statusBefore = (
    await prisma.store.findUniqueOrThrow({ where: { id: late.store.id }, select: { status: true } })
  ).status;
  await prisma.merchantSubscription.update({
    where: { id: lateSub.id },
    data: { paidThrough: new Date(Date.now() - 8 * DAY) },
  });
  const held = await shopperView(late.store);
  assert.equal(held.status, 423, "ق-269: a week past due, shoppers meet maintenance");
  assert.equal(held.payload.error.code, "STORE_IN_MAINTENANCE");
  assert.doesNotMatch(JSON.stringify(held.payload), /اشتراك|دفع|billing/i, "never told why");
  const config = await request(`/store/${late.store.slug}/public-config`);
  assert.equal(config.payload.availability.store.status, "maintenance");
  assert.equal((await shopperView(paid.store)).status, 200, "the paying merchant is untouched");
  // The market's store page says it takes no orders, as checkout refuses them.
  await prisma.store.update({
    where: { id: late.store.id },
    data: { marketStatus: "listed", marketListedAt: new Date(), marketStatusAt: new Date() },
  });
  const marketPage = await request(`/market/stores/${late.store.slug}`);
  assert.equal(marketPage.status, 200, JSON.stringify(marketPage.payload));
  assert.equal(
    marketPage.payload.store.closedForOrders,
    "المتجر مغلق للصيانة.",
    "the market page says maintenance too"
  );

  const dashboard = await request(`/merchant/stores/${late.store.slug}/status`, {
    token: late.token,
  });
  assert.equal(dashboard.status, 200, "ق-269: the dashboard keeps working");
  assert.equal(dashboard.payload.status, "maintenance");
  assert.equal(dashboard.payload.source, "billing", "…and the merchant is told it is billing");
  const switchOff = await request(`/merchant/stores/${late.store.slug}/status`, {
    method: "PUT",
    token: late.token,
    body: { status: "active" },
  });
  assert.ok(switchOff.status < 500, JSON.stringify(switchOff.payload));
  assert.equal(
    (await shopperView(late.store)).status,
    423,
    "ق-269: the merchant cannot switch the hold off"
  );

  // ── 4. the pass ────────────────────────────────────────────────────────────
  const passes = await Promise.all([advanceBillingStates(), advanceBillingStates()]);
  assert.ok(passes.reduce((n, pass) => n + pass.suspended, 0) >= 1, "the pass suspends him");
  await advanceBillingStates();
  lateSub = await activeSub(late.merchantId);
  assert.equal(lateSub.billingState, "suspended");
  assert.equal(
    await prisma.subscriptionEvent.count({
      where: { subscriptionId: lateSub.id, toState: "suspended", reason: "grace_over" },
    }),
    1,
    "three passes, one event"
  );
  const holdMail = await billingMail(late.merchantId, "subscription.suspended");
  assert.equal(holdMail.length, 1, "ق-275: three passes, one suspension email");
  const holdText = renderMessage(holdMail[0]);
  assert.match(holdText.body, /صيانة/, "it says what shoppers see");
  assert.match(holdText.body, /لوحة/, "…that the dashboard still works");
  assert.match(holdText.body, /كما كان/, "…and that payment brings the store back as it was");
  assert.equal(
    (await billingMail(late.merchantId, "subscription.past_due")).length,
    1,
    "the pass does not repeat the due notice"
  );
  assert.equal(
    (await billingMail(paid.merchantId, "subscription.past_due")).length,
    0,
    "the paying merchant gets no notice"
  );
  assert.equal(
    (await activeSub(paid.merchantId)).billingState,
    "current",
    "the pass leaves the paid merchant alone"
  );

  // ── 5. the payment ─────────────────────────────────────────────────────────
  const payment = await request(`/platform/merchants/${late.merchantId}/subscription/payments`, {
    method: "POST",
    token: ownerToken,
    body: { months: 2, note: "حوالة زين كاش" },
  });
  assert.equal(payment.status, 201, JSON.stringify(payment.payload));
  lateSub = await activeSub(late.merchantId);
  assert.equal(lateSub.billingState, "current", "paid → current");
  const lateDays = Math.round((lateSub.paidThrough.valueOf() - Date.now()) / DAY);
  assert.ok(
    lateDays >= 58 && lateDays <= 62,
    `a late payment counts from today, not from the missed date (${lateDays} days)`
  );
  assert.equal((await shopperView(late.store)).status, 200, "ق-269: the store comes back");
  const restored = (
    await prisma.store.findUniqueOrThrow({ where: { id: late.store.id }, select: { status: true } })
  ).status;
  assert.equal(restored, "active", "…as the merchant left it");
  assert.equal(
    (await request(`/market/stores/${late.store.slug}`)).payload.store.closedForOrders,
    null,
    "…and the market page reopens"
  );
  assert.ok(statusBefore, "status was read before the hold");
  const row = await prisma.subscriptionPayment.findFirstOrThrow({
    where: { subscriptionId: lateSub.id },
  });
  assert.equal(row.amountIqd, 80000, "two months of growth");
  assert.equal(row.note, "حوالة زين كاش");
  assert.equal(
    await prisma.platformAuditEvent.count({
      where: { action: "subscription_payment_recorded", entityId: late.merchantId },
    }),
    1,
    "the owner's hand is on the record"
  );
  // Paying early extends from the due date.
  const before = lateSub.paidThrough;
  await request(`/platform/merchants/${late.merchantId}/subscription/payments`, {
    method: "POST",
    token: ownerToken,
    body: { months: 1 },
  });
  const after = (await activeSub(late.merchantId)).paidThrough;
  const extended = Math.round((after.valueOf() - before.valueOf()) / DAY);
  assert.ok(extended >= 28 && extended <= 31, `early payment adds to the due date (${extended})`);
  // ق-288: a whole year paid at once leaves out the plan's free months — two by default.
  const year = await request(`/platform/merchants/${late.merchantId}/subscription/payments`, {
    method: "POST",
    token: ownerToken,
    body: { months: 12 },
  });
  assert.equal(year.status, 201, JSON.stringify(year.payload));
  assert.equal(year.payload.payment.amountIqd, 400000, "a year of growth = ten months (ق-288)");

  // ق-347: a due date on the 31st stays on the 31st. Clamped to 28 February, it used to stay on
  // the 28th from then on — every later month paid in full and delivered three days short.
  const firstJan31 = (() => {
    const year = new Date().getUTCFullYear() + 1;
    return new Date(Date.UTC(year, 0, 31, 9, 0, 0));
  })();
  const subRow = await activeSub(late.merchantId);
  await prisma.merchantSubscription.update({
    where: { id: subRow.id },
    data: { paidThrough: firstJan31, billingAnchorDay: 31 },
  });
  const payOneMonth = () =>
    request(`/platform/merchants/${late.merchantId}/subscription/payments`, {
      method: "POST",
      token: ownerToken,
      body: { months: 1 },
    });
  await payOneMonth();
  const february = (await activeSub(late.merchantId)).paidThrough;
  assert.equal(february.getUTCMonth(), 1, "31 January + 1 month is in February");
  assert.ok(february.getUTCDate() >= 28, "…on its last day");
  await payOneMonth();
  const march = (await activeSub(late.merchantId)).paidThrough;
  assert.equal(
    march.toISOString().slice(0, 10),
    `${firstJan31.getUTCFullYear()}-03-31`,
    "the next month returns to the 31st, not the 28th"
  );

  // ── 6. free plan, bad input, append-only ───────────────────────────────────
  await request(`/platform/merchants/${paid.merchantId}/subscription`, {
    method: "PUT",
    token: ownerToken,
    body: { planCode: "free", paymentReceived: false },
  });
  const freeSub = await activeSub(paid.merchantId);
  assert.equal(freeSub.paidThrough, null, "the free plan is not billed");
  assert.equal(freeSub.billingState, "current");
  const freePay = await request(`/platform/merchants/${paid.merchantId}/subscription/payments`, {
    method: "POST",
    token: ownerToken,
    body: { months: 1 },
  });
  assert.equal(freePay.status, 409, "no payment on the free plan");
  const badMonths = await request(`/platform/merchants/${late.merchantId}/subscription/payments`, {
    method: "POST",
    token: ownerToken,
    body: { months: 13 },
  });
  assert.equal(badMonths.status, 422, "twelve months at most");
  const merchantTries = await request(
    `/platform/merchants/${late.merchantId}/subscription/payments`,
    { method: "POST", token: late.token, body: { months: 1 } }
  );
  assert.ok([401, 403].includes(merchantTries.status), "a merchant cannot record his own payment");
  await assert.rejects(
    prisma.$executeRawUnsafe(
      `UPDATE subscription_payments SET amount_iqd = 0 WHERE id = '${row.id}'`
    ),
    "payments are append-only"
  );
  await assert.rejects(
    prisma.$executeRawUnsafe(
      `DELETE FROM subscription_events WHERE subscription_id = '${lateSub.id}'`
    ),
    "events are append-only"
  );
  const listed = await request("/platform/merchants?limit=100", { token: ownerToken });
  const lateRow = listed.payload.merchants.find((m) => m.id === late.merchantId);
  assert.equal(lateRow.billingState, "current", "the owner's list shows the state");
  assert.ok(lateRow.paidThrough, "…and the date paid to");

  summary.ok = true;
} finally {
  server.close();
  await prisma.$disconnect();
}
console.log(JSON.stringify({ suite: "subscription-billing", ...summary }));
