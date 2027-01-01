/**
 * ق-561 — the first hundred merchants who pay: 22,500 a month for two months, then 45,000.
 *
 *   1. TOLD: in his free month a merchant reads the price, its last day and the seats left; the
 *      owner reads the same seats, and who the offer is for.
 *   2. TWO MONTHS, whether paid one by one or at once; the month after them is the plan's price,
 *      in what he pays, his page, his wallet and the owner's list alike.
 *   3. THE DAY IS THE MONEY'S: come on the seventh day and written on the tenth, it has the offer;
 *      come on the eighth, it is 45,000. Both where he is moved and where a payment is recorded.
 *   4. «باقة 45» BY THE MONTH ALONE: a year, «باقة 85» and an amount of the owner's own take no
 *      seat and leave none to take later.
 *   5. WORTH WHAT WAS PAID: offer days moved to another plan count at 22,500.
 *   6. A HUNDRED: of two payments for the last seat one has it; the next pays 45,000 and nobody is
 *      told of it any more, whichever moment of the day his came. Money that came on a day before
 *      has one all the same.
 *   7. A payment taken back gives its seat back.
 *
 * Run: pnpm first-offer:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { planChange } from "./helpers/plan-change.js";
import { planMerchants } from "./helpers/plan-merchants.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `fo${Date.now().toString(36)}`;
const { prisma, server, request } = await startTestApi("first-offer-test-secret-only");
const { FIRST_OFFER } = await import("../../shared/plans/first-offer.ts");
const { expireLapsedTrials } = await import("../src/notifications/trial-expiry-scanner.ts");
const { baghdadDay } = await import("../src/services/store-traffic.service.ts");

const DAY = 86_400_000;
const [OFFER, FULL] = [22_500, 45_000];
const daysAgo = (days) => new Date(Date.now() - days * DAY);
/** A past day as the owner's form sends it: its noon in Baghdad. */
const cameOn = (days) => `${baghdadDay(daysAgo(days))}T09:00:00.000Z`;
const day = (value) => baghdadDay(new Date(value));

const seated = [];
try {
  const owner = await platformOwnerToken(request, testId);
  const next = planMerchants(request, prisma, { testId, owner });
  const ok = (answer, status = 200) => {
    assert.equal(answer.status, status, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const desk = async () => ok(await request("/platform/first-offer", { token: owner })).offer;
  const page = async (one) => ok(await request("/merchant/subscription", { token: one.token }));
  const inList = async ({ merchantId: id }) => {
    const { email } = await prisma.merchant.findUniqueOrThrow({ where: { id } });
    const at = `/platform/merchants?q=${encodeURIComponent(email)}`;
    return ok(await request(at, { token: owner })).merchants.find((row) => row.id === id);
  };
  const move = async (one, planCode, paidAt, paymentReceived = true) => {
    const at = `/platform/merchants/${one.merchantId}/subscription`;
    const body = await planChange(prisma, one.merchantId, { planCode, paymentReceived, paidAt });
    const query = new URLSearchParams({ planCode, paymentReceived, ...(paidAt ? { paidAt } : {}) });
    const read = ok(await request(`${at}/change-preview?${query}`, { token: owner })).preview;
    ok(await request(at, { method: "PUT", token: owner, body }));
    return read.amountIqd;
  };
  const pay = async (one, body) =>
    request(`/platform/merchants/${one.merchantId}/subscription/payments`, {
      ...{ method: "POST", token: owner },
      body: { requestId: randomUUID(), months: 1, method: "cash", ...body },
    });
  const paid = async (one, body) => ok(await pay(one, body), 201).payment.amountIqd;
  const written = ({ merchantId }) =>
    prisma.subscriptionPayment.findMany({
      where: { merchantId, correction: null },
      orderBy: { createdAt: "asc" },
    });
  const amounts = async (one) => (await written(one)).map((row) => row.amountIqd);
  /** His free month's last day was `over` days ago. */
  const monthOver = async (one, over) => {
    await prisma.merchantSubscription.updateMany({
      where: { merchantId: one.merchantId },
      data: { startedAt: daysAgo(over + 30), endsAt: daysAgo(over - 7) },
    });
    await expireLapsedTrials();
  };

  // ── 1. told ────────────────────────────────────────────────────────────────
  const before = await desk();
  assert.deepEqual(
    [before.seats, before.months, before.monthlyPriceIqd, before.thenIqd, before.planName],
    [100, 2, OFFER, FULL, "باقة 45"]
  );
  assert.equal(before.seatsLeft, 100 - before.taken);
  assert.ok(before.taken < 90, `this database has seats left (${before.taken} taken)`);
  const first = await next();
  const told = (await page(first)).offer;
  const { until, ...terms } = told;
  assert.deepEqual(terms, {
    ...{ state: "open", seatsLeft: before.seatsLeft },
    ...{ monthlyPriceIqd: OFFER, thenIqd: FULL, months: 2 },
  });
  assert.equal(day(until), day(daysAgo(-37)), "the seventh day after the free month");
  assert.deepEqual((await inList(first)).offer, told, "the owner reads the same of him");

  // ── 2. two months ──────────────────────────────────────────────────────────
  assert.equal(await move(first, "growth"), OFFER, "the owner reads the amount before he confirms");
  assert.deepEqual(await amounts(first), [OFFER]);
  const held = await page(first);
  const [month] = await written(first);
  const ends = new Date(held.offer.until);
  assert.equal(held.offer.state, "held");
  const span = Math.round((ends - month.periodFrom) / DAY);
  assert.ok(span >= 59 && span <= 62, `two months from the first (${span})`);
  assert.equal(held.plan.monthlyPriceIqd, FULL, "the plan's own price is as it was");
  assert.equal(held.renewal.monthlyPriceIqd, OFFER, "the second month");
  const { wallet } = ok(await request("/merchant/finance/wallet", { token: first.token }));
  assert.equal(wallet.subscription.monthlyPriceIqd, OFFER);
  assert.equal((await inList(first)).renewalPriceIqd, OFFER);
  assert.equal((await desk()).seatsLeft, before.seatsLeft - 1, "one seat");
  assert.equal(await paid(first), OFFER);
  assert.equal((await page(first)).renewal.monthlyPriceIqd, FULL, "and then its own price");
  assert.equal((await inList(first)).renewalPriceIqd, FULL);
  assert.equal(await paid(first), FULL);
  assert.equal((await desk()).seatsLeft, before.seatsLeft - 1, "still one");

  const atOnce = await next();
  await move(atOnce, "growth", undefined, false);
  assert.equal(await paid(atOnce, { months: 3 }), 2 * OFFER + FULL, "three months at once");
  const [three] = await written(atOnce);
  assert.deepEqual([three.offerMonths, three.offerPriceIqd], [2, OFFER]);

  // ── 3. the day is the money's ──────────────────────────────────────────────
  const tenth = async () => {
    const one = await next();
    await monthOver(one, 10);
    assert.equal((await page(one)).plan.code, "free");
    assert.equal((await page(one)).offer, null, "on the tenth day it is not his to take");
    return one;
  };
  const inTime = await tenth();
  assert.equal(await move(inTime, "growth", cameOn(3)), OFFER, "the seventh day");
  const [kept] = await written(inTime);
  assert.deepEqual([kept.amountIqd, day(kept.paidAt)], [OFFER, day(daysAgo(3))]);
  assert.ok(
    kept.paidThroughAfter > new Date(Date.now() + 27 * DAY),
    "his month begins as he moves"
  );
  const late = await tenth();
  assert.equal(await move(late, "growth", cameOn(2)), FULL, "the eighth day");
  assert.deepEqual(await amounts(late), [FULL]);
  assert.equal(await paid(late), FULL, "and so the month after it");
  const recorded = async (days) => {
    const one = await tenth();
    await move(one, "growth", undefined, false);
    return paid(one, { paidAt: cameOn(days) });
  };
  assert.deepEqual([await recorded(3), await recorded(2)], [OFFER, FULL], "recorded on its own");
  const sixth = await next();
  await monthOver(sixth, 6);
  assert.equal((await page(sixth)).offer.state, "open", "in the week after the free month");
  const ahead = new Date(Date.now() + DAY).toISOString();
  const body = await planChange(prisma, sixth.merchantId, {
    ...{ planCode: "growth", paymentReceived: true, paidAt: ahead },
  });
  const early = await request(`/platform/merchants/${sixth.merchantId}/subscription`, {
    ...{ method: "PUT", token: owner, body },
  });
  assert.equal(early.payload.error.code, "INVALID_PAYMENT_DATE", "not a day to come");

  // ── 4. «باقة 45» by the month alone ────────────────────────────────────────
  const taken = (await desk()).taken;
  const yearly = await next();
  await move(yearly, "growth", undefined, false);
  assert.equal(await paid(yearly, { months: 12 }), 8 * FULL, "a year has its own free months");
  assert.equal(await paid(yearly), FULL);
  const bigger = await next();
  assert.equal(await move(bigger, "pro"), 85_000);
  assert.equal(await move(bigger, "growth"), FULL, "his first payment was for another plan");
  const agreed = await next();
  await move(agreed, "growth", undefined, false);
  assert.equal(await paid(agreed, { amountIqd: 30_000 }), 30_000);
  assert.equal((await written(agreed))[0].offerMonths, 0, "the owner's own amount");
  assert.equal((await desk()).taken, taken, "no seat of the three");

  // ── 5. worth what was paid ─────────────────────────────────────────────────
  const [{ paidThrough }] = await prisma.merchantSubscription.findMany({
    where: { merchantId: inTime.merchantId, status: "active" },
  });
  const left = (paidThrough - Date.now()) / DAY;
  await move(inTime, "pro", undefined, false);
  const moved = await prisma.merchantSubscription.findFirstOrThrow({
    where: { merchantId: inTime.merchantId, status: "active" },
  });
  const worth = (moved.paidThrough - Date.now()) / DAY;
  assert.ok(Math.abs(worth - (left * OFFER) / 85_000) < 0.1, `${worth} days of ${left}`);
  assert.equal((await page(inTime)).offer, null, "the offer is of «باقة 45»");

  // ── 6. a hundred ───────────────────────────────────────────────────────────
  const growth = await prisma.plan.findUniqueOrThrow({
    where: { code: FIRST_OFFER.planCode },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  const waiting = [];
  for (let n = 0; n < 5; n += 1) {
    const one = await next();
    await move(one, "growth", undefined, false);
    waiting.push(one);
  }
  const free = (await desk()).seatsLeft - 1;
  for (let n = 0; n < free; n += 1) {
    const merchant = await prisma.merchant.create({
      data: { email: `${testId}.s${n}@codiq.test`, businessName: `مقعد ${n}`, passwordHash: "x" },
    });
    const subscription = await prisma.merchantSubscription.create({
      data: { merchantId: merchant.id, planId: growth.id, status: "active" },
    });
    const payment = await prisma.subscriptionPayment.create({
      data: {
        ...{ merchantId: merchant.id, subscriptionId: subscription.id, months: 1 },
        ...{ amountIqd: OFFER, offerMonths: 1, offerPriceIqd: OFFER },
        ...{ paidThroughAfter: daysAgo(-20), periodFrom: daysAgo(10), recordedByLabel: testId },
        ...{ planVersionId: growth.versions[0].id, paidAt: daysAgo(1) },
      },
    });
    seated.push(payment.id);
  }
  assert.equal((await desk()).seatsLeft, 1);
  const [a, b, beforeIt, after, sameDay] = waiting;
  const both = await Promise.all([paid(a), paid(b)]);
  assert.deepEqual(both.sort(), [OFFER, FULL], "the hundredth has it, the next does not");
  const full = await desk();
  assert.deepEqual([full.taken, full.seatsLeft], [100, 0]);
  assert.equal((await page(after)).offer, null, "nobody is told of it any more");
  assert.equal((await inList(after)).renewalPriceIqd, FULL);
  const [last] = (await Promise.all([written(a), written(b)])).flat().filter((p) => p.offerMonths);
  const justBefore = new Date(last.paidAt - 1).toISOString();
  assert.equal(await paid(sameDay, { paidAt: justBefore }), FULL, "a day has no order in it");
  assert.equal(await paid(beforeIt, { paidAt: cameOn(2) }), OFFER, "his money came before");
  assert.equal((await desk()).seatsLeft, 0);

  // ── 7. a seat given back ───────────────────────────────────────────────────
  const correct = async (one) => {
    const [row] = await written(one);
    const at = `/platform/merchants/${one.merchantId}/subscription/payments/${row.id}/correction`;
    ok(await request(at, { method: "POST", token: owner, body: { reason: "كُتبت غلطاً" } }), 201);
  };
  await correct(beforeIt);
  await correct((await amounts(a))[0] === OFFER ? a : b);
  assert.equal((await desk()).seatsLeft, 1);
  assert.equal((await page(after)).offer.seatsLeft, 1);
  assert.equal(await paid(after), OFFER, "the seat is his now");
  console.log(JSON.stringify({ firstOffer: "ok", testId }));
} finally {
  // The seats are the platform's: the other suites of this database find them free.
  await prisma.subscriptionPaymentCorrection.createMany({
    data: seated.map((paymentId) => ({ paymentId, reason: testId, recordedByLabel: testId })),
  });
  server.close();
  await prisma.$disconnect();
}
