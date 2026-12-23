/**
 * ق-410 — moving a merchant to another plan, and the money of a plan.
 *
 *   1. PAID DAYS ARE HIS: they move to the new plan at their value — a year paid in advance is
 *      never shortened to a month — and what the owner reads before is what is written;
 *   2. THE FREE PLAN CARRIES NO DAYS: with paid days left the move waits for the owner's word;
 *   3. ONE CONFIRMATION, ONE CHANGE: a second press finds another subscription and is told;
 *   4. A LATE PAYMENT: inside the week of grace it counts from the day it was due, after it from
 *      the day it was paid; moving without paying leaves a late merchant late;
 *   5. ONE PRESS, ONE PAYMENT, dated the day it came;
 *   6. THE PRICE IS THE PLAN'S: another amount, and the prices themselves, are the owner's alone;
 *   7. A PAYMENT WRITTEN BY MISTAKE: the last one is taken back by the owner, and the subscription
 *      returns to the date it had; the payment stays in the record;
 *   8. …AFTER A CHANGE OF PLAN too: the date is what it would have been without the mistake, what
 *      was really paid since keeps its months, and the free plan has no date to move.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const DAY = 86_400_000;
const testId = `planchange-${Date.now()}`;
const digits = String(Date.now()).slice(-7);
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { server, request, prisma } = await startTestApi(
  "plan-change-test-secret-only-not-for-production"
);
const { createTypedSession } = await import("../src/auth/identity.ts");

try {
  const owner = await platformOwnerToken(request, testId);
  const supervisor = await prisma.platformStaff.create({
    data: {
      email: `${testId}.supervisor@codiq.test`,
      passwordHash: "unused",
      displayName: "supervisor",
      roleCode: "supervisor",
      totpSecret: "unused-in-this-suite",
      totpEnabledAt: new Date(),
    },
  });
  const staff = await createTypedSession("platform_staff", supervisor.id);
  const price = async (code) =>
    (await prisma.plan.findUniqueOrThrow({ where: { code } })).monthlyPriceIqd;
  const [growth, pro] = [await price("growth"), await price("pro")];
  assert.ok(growth > 0 && pro > growth, "two paid plans, one dearer");

  let n = 0;
  const merchant = async () => {
    n += 1;
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag: `m${n}`,
      phone: `+96477${digits}${n}`,
      password: "PlanChange!2026",
    });
    return (await prisma.store.findUniqueOrThrow({ where: { id: store.id } })).merchantId;
  };
  const active = (merchantId) =>
    prisma.merchantSubscription.findFirstOrThrow({ where: { merchantId, status: "active" } });
  const at = (merchantId) => `/platform/merchants/${merchantId}/subscription`;
  const preview = async (merchantId, planCode, paymentReceived) => {
    const query = new URLSearchParams({ planCode, paymentReceived: String(paymentReceived) });
    const read = await request(`${at(merchantId)}/change-preview?${query}`, { token: owner });
    assert.equal(read.status, 200, JSON.stringify(read.payload));
    return read.payload.preview;
  };
  const change = (merchantId, body, token = owner) =>
    request(at(merchantId), { method: "PUT", token, body });
  /** Reads the outcome, confirms it, and requires that the write did what was read. */
  const move = async (merchantId, planCode, paymentReceived, extra = {}) => {
    const read = await preview(merchantId, planCode, paymentReceived);
    const answer = await change(merchantId, {
      planCode,
      paymentReceived,
      expectedSubscriptionId: read.subscriptionId,
      ...extra,
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    const row = await active(merchantId);
    const gap = (row.paidThrough?.valueOf() ?? 0) - new Date(read.paidThrough ?? 0).valueOf();
    assert.ok(Math.abs(gap) < 60_000, `the date written is the date read (${gap}ms)`);
    assert.equal(row.billingState, read.state, "…and so is the state");
    return { read, row };
  };
  const pay = (merchantId, body, token = owner) =>
    request(`${at(merchantId)}/payments`, {
      method: "POST",
      token,
      body: { requestId: randomUUID(), ...body },
    });
  const daysLeft = (row) => Math.round((row.paidThrough.valueOf() - Date.now()) / DAY);
  const setDue = async (merchantId, days) => {
    const { id } = await active(merchantId);
    const due = new Date(Date.now() + days * DAY);
    const state = days >= 0 ? "current" : days >= -7 ? "past_due" : "suspended";
    await prisma.merchantSubscription.update({
      where: { id },
      data: { paidThrough: due, billingAnchorDay: due.getUTCDate(), billingState: state },
    });
    return due;
  };

  // ── 1. a year paid, then a dearer plan, and back ───────────────────────────
  const yearly = await merchant();
  await move(yearly, "growth", true);
  assert.equal((await pay(yearly, { months: 12 })).status, 201);
  const paidDays = daysLeft(await active(yearly));
  assert.ok(paidDays > 380, `a month and a year paid (${paidDays})`);
  const dearer = await move(yearly, "pro", false);
  const worth = Math.round((paidDays * growth) / pro);
  assert.ok(Math.abs(daysLeft(dearer.row) - worth) <= 1, `${daysLeft(dearer.row)} ≈ ${worth}`);
  assert.deepEqual([dearer.read.lostDays, dearer.read.state], [0, "current"]);
  assert.ok(Math.abs(dearer.read.convertedDays - worth) <= 1, "the preview says the days");
  const back = await move(yearly, "growth", true);
  const returned = daysLeft(back.row);
  assert.ok(Math.abs(returned - paidDays - 30) <= 3, `and back, with a month more (${returned})`);

  // A trial has days nobody paid for: the outcome names the day it would have ended.
  const trying = await merchant();
  const ends = new Date(Date.now() + 10 * DAY);
  await prisma.merchantSubscription.update({
    where: { id: (await active(trying)).id },
    data: { endsAt: ends },
  });
  const early = await move(trying, "growth", true, { paymentMethod: "fib" });
  assert.equal(new Date(early.read.trialEndsAt).valueOf(), ends.valueOf());
  assert.equal(dearer.read.trialEndsAt, null);
  const firstMonth = { merchantId: trying };
  const { method } = await prisma.subscriptionPayment.findFirstOrThrow({ where: firstMonth });
  assert.equal(method, "fib", "how the first month came is recorded with it");

  // ── 2. the free plan ───────────────────────────────────────────────────────
  const toFree = await preview(yearly, "free", false);
  assert.ok(toFree.lostDays > 380, "the owner reads the days that would end");
  const body = { planCode: "free", expectedSubscriptionId: toFree.subscriptionId };
  const unsaid = await change(yearly, body);
  assert.equal(unsaid.status, 409, JSON.stringify(unsaid.payload));
  assert.equal(unsaid.payload.error.code, "PAID_DAYS_LEFT");
  assert.equal((await active(yearly)).id, toFree.subscriptionId, "nothing moved");
  assert.equal((await change(yearly, { ...body, acceptLostDays: true })).status, 200);
  assert.equal((await active(yearly)).paidThrough, null, "said, it moves");

  // ── 3. one confirmation, one change ────────────────────────────────────────
  const twice = await merchant();
  const read = await preview(twice, "growth", true);
  const confirmed = {
    planCode: "growth",
    paymentReceived: true,
    expectedSubscriptionId: read.subscriptionId,
  };
  const answers = await Promise.all([change(twice, confirmed), change(twice, confirmed)]);
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
  assert.equal(
    answers.find((answer) => answer.status === 409).payload.error.code,
    "SUBSCRIPTION_CHANGED"
  );
  assert.equal(
    await prisma.subscriptionPayment.count({ where: { merchantId: twice } }),
    1,
    "one month paid, one payment"
  );
  const silent = await change(twice, { planCode: "pro" });
  assert.equal(silent.status, 422, "a change names the subscription it was read for");

  // ── 4. a late payment ──────────────────────────────────────────────────────
  const late = await merchant();
  await move(late, "growth", true);
  const missed = await setDue(late, -5);
  const still = await move(late, "pro", false);
  assert.equal(still.row.paidThrough.valueOf(), missed.valueOf(), "moving keeps the day due");
  assert.equal(still.row.billingState, "past_due");
  await pay(late, { months: 1 });
  const inGrace = await active(late);
  const fromDue = Math.round((inGrace.paidThrough.valueOf() - missed.valueOf()) / DAY);
  assert.ok(fromDue >= 28 && fromDue <= 31, `in grace: from the day it was due (${fromDue})`);
  assert.equal(inGrace.billingState, "current");
  await setDue(late, -20);
  await pay(late, { months: 1 });
  const afterHold = daysLeft(await active(late));
  assert.ok(afterHold >= 28 && afterHold <= 31, `held: from the day he paid (${afterHold})`);

  // ── 5. one press, one payment, its day ─────────────────────────────────────
  await setDue(late, -20);
  const cameOn = new Date(Date.now() - 2 * DAY).toISOString();
  const press = {
    requestId: randomUUID(),
    months: 1,
    method: "asiahawala",
    paidAt: cameOn,
  };
  const before = await prisma.subscriptionPayment.count({ where: { merchantId: late } });
  const pressed = await Promise.all([pay(late, press), pay(late, press)]);
  assert.deepEqual(
    pressed.map((answer) => answer.status),
    [201, 201]
  );
  assert.equal(pressed[0].payload.payment.id, pressed[1].payload.payment.id);
  assert.equal(await prisma.subscriptionPayment.count({ where: { merchantId: late } }), before + 1);
  const once = daysLeft(await active(late));
  assert.ok(once >= 26 && once <= 29, `one month, from the day the money came (${once})`);
  const stored = await prisma.subscriptionPayment.findUniqueOrThrow({
    where: { id: pressed[0].payload.payment.id },
  });
  assert.deepEqual([stored.method, stored.paidAt.toISOString()], ["asiahawala", cameOn]);
  const tomorrow = new Date(Date.now() + DAY).toISOString();
  assert.equal((await pay(late, { months: 1, paidAt: tomorrow })).status, 422, "not ahead of now");

  // ── 6. the price is the plan's ─────────────────────────────────────────────
  const discounted = await pay(late, { months: 1, amountIqd: 0 }, staff);
  assert.equal(discounted.status, 403, JSON.stringify(discounted.payload));
  assert.equal(discounted.payload.error.code, "OWNER_ONLY");
  const atPrice = await pay(late, { months: 1, amountIqd: pro }, staff);
  assert.equal(atPrice.status, 201, JSON.stringify(atPrice.payload));
  assert.equal((await pay(late, { months: 1, amountIqd: 1000 })).status, 201, "the owner may");
  const growthPlan = await prisma.plan.findUniqueOrThrow({ where: { code: "growth" } });
  const patch = (token, change) =>
    request(`/platform/plans/${growthPlan.id}`, { method: "PATCH", token, body: change });
  for (const change of [{ monthlyPriceIqd: 1 }, { annualMonthsFree: 11 }]) {
    const refused = await patch(staff, change);
    assert.equal(refused.status, 403, `${JSON.stringify(change)} ${refused.status}`);
  }
  const unchanged = await prisma.plan.findUniqueOrThrow({ where: { code: "growth" } });
  assert.equal(unchanged.monthlyPriceIqd, growth);

  // ── 7. a payment written by mistake ────────────────────────────────────────
  const wrong = await merchant();
  await move(wrong, "growth", true);
  const kept = await active(wrong);
  const good = await prisma.subscriptionPayment.findFirstOrThrow({ where: { merchantId: wrong } });
  const mistaken = (await pay(wrong, { months: 12 })).payload.payment;
  const correct = (paymentId, token = owner) =>
    request(`${at(wrong)}/payments/${paymentId}/correction`, {
      method: "POST",
      token,
      body: { reason: "شهر واحد لا سنة" },
    });
  assert.equal((await correct(mistaken.id, staff)).status, 403, "the owner alone");
  const notLast = await correct(good.id);
  assert.equal(notLast.payload.error?.code, "PAYMENT_NOT_LAST", "the last one first");
  assert.equal((await correct(mistaken.id)).status, 201);
  const restored = await active(wrong);
  assert.deepEqual(
    [restored.paidThrough.valueOf(), restored.billingAnchorDay],
    [kept.paidThrough.valueOf(), kept.billingAnchorDay],
    "the subscription is where it was before the mistake"
  );
  const secondTime = await correct(mistaken.id);
  assert.equal(secondTime.payload.error?.code, "PAYMENT_ALREADY_CORRECTED");
  assert.ok(
    await prisma.subscriptionPayment.findUnique({ where: { id: mistaken.id } }),
    "the payment stays in the record"
  );
  await assert.rejects(
    prisma.$executeRawUnsafe(
      `DELETE FROM subscription_payment_corrections WHERE payment_id = '${mistaken.id}'`
    )
  );
  assert.equal(
    await prisma.platformAuditEvent.count({
      where: { action: "subscription_payment_corrected", entityId: wrong },
    }),
    1
  );

  // ── 8. …and the plan changed since ─────────────────────────────────────────
  const correctOf = async (merchantId, paymentId) => {
    const answer = await request(`${at(merchantId)}/payments/${paymentId}/correction`, {
      method: "POST",
      token: owner,
      body: { reason: "كُتبت بالغلط" },
    });
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
  };
  /** On growth to a day, with a year written by mistake after it. */
  const mistakenYear = async (dueInDays) => {
    const merchantId = await merchant();
    await move(merchantId, "growth", true);
    const due = await setDue(merchantId, dueInDays);
    const { id } = (await pay(merchantId, { months: 12 })).payload.payment;
    return { merchantId, due, id };
  };
  const near = (date, expected, what) =>
    assert.ok(Math.abs(date - expected) < 60_000, `${what}: ${date} ≈ ${new Date(expected)}`);
  const atProPrice = (due) => Date.now() + ((due - Date.now()) * growth) / pro;

  const carried = await mistakenYear(20);
  await move(carried.merchantId, "pro", false);
  assert.ok(daysLeft(await active(carried.merchantId)) > 100, "the year moved with him");
  await correctOf(carried.merchantId, carried.id);
  const asIfNever = await active(carried.merchantId);
  near(asIfNever.paidThrough, atProPrice(carried.due), "his own twenty days, at the new price");

  // He was late without it: the day he was due is the day he is due.
  const wasLate = await mistakenYear(-20);
  await move(wasLate.merchantId, "pro", false);
  await correctOf(wasLate.merchantId, wasLate.id);
  const lateAgain = await active(wasLate.merchantId);
  assert.equal(lateAgain.paidThrough.valueOf(), wasLate.due.valueOf());
  assert.equal(lateAgain.billingState, "suspended");

  // Two changes, a month paid with the second and three after it: real money keeps its months.
  const since = await mistakenYear(20);
  await move(since.merchantId, "pro", false);
  await move(since.merchantId, "growth", true);
  const quarter = (await pay(since.merchantId, { months: 3 })).payload.payment;
  const paidIn = async () => {
    const { _sum, _count } = await prisma.subscriptionPayment.aggregate({
      where: { merchantId: since.merchantId, correction: null },
      _sum: { amountIqd: true, months: true },
      _count: true,
    });
    return [_sum.amountIqd, _sum.months, _count];
  };
  const [amount, months, count] = await paidIn();
  await correctOf(since.merchantId, since.id);
  assert.deepEqual(
    await paidIn(),
    [amount - 12 * growth + growthPlan.annualMonthsFree * growth, months - 12, count - 1],
    "one payment less"
  );
  const real = await active(since.merchantId);
  const span = Math.round((real.paidThrough - since.due) / DAY);
  assert.ok(span >= 119 && span <= 124, `four months from the day he was due (${span})`);
  const chain = await prisma.subscriptionPayment.findMany({
    where: { subscriptionId: real.id, correction: null },
    orderBy: { paidThroughAfter: "asc" },
  });
  assert.equal(chain[0].paidThroughAfter.valueOf(), chain[1].paidThroughBefore.valueOf());
  assert.equal(chain[1].paidThroughAfter.valueOf(), real.paidThrough.valueOf());
  assert.equal(chain[1].paidAt.valueOf(), new Date(quarter.paidAt).valueOf(), "the day it came");
  await correctOf(since.merchantId, chain[1].id);
  const monthOnly = await active(since.merchantId);
  assert.equal(monthOnly.paidThrough.valueOf(), chain[0].paidThroughAfter.valueOf());

  const onFree = await mistakenYear(20);
  await move(onFree.merchantId, "free", false, { acceptLostDays: true });
  const freeRow = await active(onFree.merchantId);
  await correctOf(onFree.merchantId, onFree.id);
  assert.deepEqual(await active(onFree.merchantId), freeRow, "the free plan has no date to move");

  console.log(JSON.stringify({ suite: "plan-change", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
