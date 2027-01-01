/**
 * ق-415 — the terms a subscription renews on.
 *
 *   1. ONE VERSION: after a renewal the price paid and the limits are of the same published version,
 *      and the subscription moves to it on the first day of the new period;
 *   2. PAYING EARLY buys the coming period and leaves the running one as it is; a payment taken
 *      back leaves no trace on the terms;
 *   3. HE HEARS FIRST: one mail per new version, and his screen, say the price and the day. The
 *      screen, the mail, the wallet, the owner's list and the payment read one number;
 *   4. A version published in the last seven days before a due day waits for the one after it;
 *   5. paid days moved to another plan are worth what each was paid under;
 *   6. AFTER THE WEEK OF GRACE a payment begins its own period, on the version published seven days
 *      or more before it; inside that week it is still the due day's.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { planChange } from "./helpers/plan-change.js";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const DAY = 86_400_000;
const [OLD, NEW] = [40_000, 60_000];
const testId = `renewal-${Date.now()}`;
const digits = String(Date.now()).slice(-7);
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { server, request, prisma } = await startTestApi(
  "renewal-terms-test-secret-only-not-for-production"
);
const { activePlanForMerchant } = await import("../src/services/entitlement/plans.ts");
const { queueRenewalNotices } = await import("../src/services/entitlement/renewal-notice.ts");
const { advanceBillingStates } = await import("../src/services/entitlement/billing.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const { baghdadDay } = await import("../src/services/store-traffic.service.ts");

try {
  const owner = await platformOwnerToken(request, testId);
  const makePlan = async (tag, monthlyPriceIqd) => {
    const made = await request("/platform/plans", {
      method: "POST",
      token: owner,
      body: {
        code: `rt-${tag}-${digits}`,
        name: `خطة ${tag}`,
        monthlyPriceIqd,
        commissionBps: 300,
        limits: { max_stores: 1, max_products: 500, max_monthly_orders: 100 },
      },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return made.payload.plan;
  };
  const plan = await makePlan("a", OLD);
  const other = await makePlan("b", OLD);

  let n = 0;
  const merchant = async (planCode = plan.code) => {
    n += 1;
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag: `m${n}`,
      phone: `+96477${digits}${n}`,
      password: "RenewalTerms!2026",
    });
    const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    const at = `/platform/merchants/${merchantId}/subscription`;
    const moved = await request(at, {
      method: "PUT",
      token: owner,
      body: await planChange(prisma, merchantId, { planCode, paymentReceived: true }),
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.payload));
    const active = () =>
      prisma.merchantSubscription.findFirstOrThrow({ where: { merchantId, status: "active" } });
    const pay = async (months = 1, paidAt) => {
      const body = { requestId: randomUUID(), months, paidAt };
      const paid = await request(`${at}/payments`, { method: "POST", token: owner, body });
      assert.equal(paid.status, 201, JSON.stringify(paid.payload));
      return paid.payload.payment;
    };
    const termsAt = async (when) => {
      const { monthlyPriceIqd, limits, commissionBps } = await activePlanForMerchant(
        prisma,
        merchantId,
        when
      );
      return [monthlyPriceIqd, limits.max_products, commissionBps];
    };
    const setDue = async (days) => {
      const paidThrough = new Date(Date.now() + days * DAY);
      await prisma.merchantSubscription.update({
        where: { id: (await active()).id },
        data: { paidThrough, billingAnchorDay: paidThrough.getUTCDate() },
      });
    };
    return { ...store, merchantId, at, active, pay, termsAt, setDue };
  };
  const [early, close] = [await merchant(), await merchant()];
  await close.setDue(3);
  const dueDay = (await early.active()).paidThrough;
  const [before, after] = [new Date(dueDay.valueOf() - 1), new Date(dueDay.valueOf() + 1)];
  const [oldTerms, newTerms] = [
    [OLD, 500, 300],
    [NEW, 900, 200],
  ];
  const published = await request(`/platform/plans/${plan.id}`, {
    method: "PATCH",
    token: owner,
    body: { monthlyPriceIqd: NEW, commissionBps: 200, limits: { max_products: 900 } },
  });
  assert.equal(published.payload.plan.publishedVersion, 2, JSON.stringify(published.payload));

  // ── 3. he hears first, everywhere the same number ──────────────────────────
  const screen = async (who) => {
    const {
      plan: terms,
      entitlements,
      renewal,
    } = (await request("/merchant/subscription", { token: who.token })).payload;
    const products = entitlements.find((row) => row.feature === "max_products").limit;
    return { price: terms.monthlyPriceIqd, products, renewal };
  };
  const listed = async (who) =>
    (await request("/platform/merchants?limit=100", { token: owner })).payload.merchants.find(
      (row) => row.id === who.merchantId
    ).renewalPriceIqd;
  const mails = (who) =>
    prisma.notificationOutbox.findMany({
      where: {
        eventType: "subscription.renewal_terms",
        payload: { path: ["merchantId"], equals: who.merchantId },
      },
      orderBy: { createdAt: "asc" },
    });
  const coming = {
    from: dueDay.toISOString(),
    paid: false,
    monthlyPriceIqd: NEW,
    changes: [
      { label: "عدد المنتجات", unit: "count", from: 500, to: 900 },
      { label: "عمولة طلبات السوق", unit: "bps", from: 300, to: 200 },
    ],
  };
  const today = await screen(early);
  assert.deepEqual([today.price, today.products], [OLD, 500], "today he is on what he paid for");
  assert.deepEqual(today.renewal, { dueAt: coming.from, monthlyPriceIqd: NEW, coming });
  assert.equal(await listed(early), NEW, "whoever records the payment reads the same price");
  await Promise.all([queueRenewalNotices(), queueRenewalNotices()]);
  await queueRenewalNotices();
  const [mail, ...repeated] = await mails(early);
  assert.equal(repeated.length, 0, "three passes, one mail");
  assert.equal(mail.recipient, `${testId}.m1@codiq.test`);
  const { subject, body } = renderMessage(mail);
  assert.ok(subject.includes(baghdadDay(dueDay)), "the day");
  for (const said of ["60,000", "40,000", "500", "900", "2%", "3%"])
    assert.ok(body.includes(said), `${said} in: ${body}`);

  // ── 1, 2. the payment and the limits after it ──────────────────────────────
  const first = await early.pay();
  assert.equal(first.amountIqd, NEW, "the renewal is priced from the version it moves to");
  assert.deepEqual(await early.termsAt(after), newTerms, "…and that version's limits begin");
  assert.deepEqual(await early.termsAt(before), oldTerms, "to the last moment of the period paid");
  assert.deepEqual(await early.termsAt(), oldTerms, "paying early changes nothing today");
  const paidAhead = await screen(early);
  assert.deepEqual([paidAhead.price, paidAhead.products], [OLD, 500]);
  assert.deepEqual(
    paidAhead.renewal.coming,
    { ...coming, paid: true },
    "paid, and its day is said"
  );
  const counts = async () =>
    (await request("/platform/plans", { token: owner })).payload.plans.find(
      (row) => row.id === plan.id
    ).subscribers;
  assert.deepEqual(await counts(), { onCurrentVersion: 0, onOlderVersions: 2 });

  // A payment taken back: the coming period is unpaid again, on the same terms.
  const undone = await request(`${early.at}/payments/${first.id}/correction`, {
    method: "POST",
    token: owner,
    body: { reason: "دفعة بالغلط" },
  });
  assert.equal(undone.status, 201, JSON.stringify(undone.payload));
  assert.deepEqual(await early.termsAt(after), oldTerms, "nothing was paid for the new period");
  assert.deepEqual((await screen(early)).renewal.coming, coming);

  // ── 5. paid days are worth what they were paid under ───────────────────────
  await early.pay();
  const query = new URLSearchParams({ planCode: other.code, paymentReceived: "false" });
  const { preview } = (await request(`${early.at}/change-preview?${query}`, { token: owner }))
    .payload;
  const daysTo = (date) => (new Date(date).valueOf() - Date.now()) / DAY;
  const [atOld, all] = [daysTo(dueDay), daysTo((await early.active()).paidThrough)];
  const worth = atOld + ((all - atOld) * NEW) / OLD;
  assert.ok(Math.abs(preview.convertedDays - worth) <= 1, `${preview.convertedDays} ≈ ${worth}`);

  // ── 4. a version too close to the due day waits ────────────────────────────
  const soon = await screen(close);
  assert.deepEqual([soon.renewal.monthlyPriceIqd, soon.renewal.coming], [OLD, null]);
  assert.equal((await mails(close)).length, 0, "nothing to tell him yet");
  await close.setDue(-1);
  const { wallet } = (await request("/merchant/finance/wallet", { token: close.token })).payload;
  assert.deepEqual([wallet.subscription.dueIqd, wallet.dueToCodiqIqd], [OLD, OLD]);
  assert.equal((await close.pay()).amountIqd, OLD, "due now: the price he knew");
  assert.deepEqual(await close.termsAt(), oldTerms);
  assert.equal((await screen(close)).renewal.monthlyPriceIqd, NEW, "…and the next one is said");
  await queueRenewalNotices();
  assert.equal((await mails(close)).length, 1);
  await close.setDue(-1);
  assert.equal((await close.pay()).amountIqd, OLD, "a due day moved closer than the notice waits");
  await close.setDue(8);
  await prisma.$executeRaw`
    INSERT INTO plan_versions (plan_id, version, monthly_price_iqd, commission_bps, limits, created_at)
    SELECT plan_id, 3, 70000, commission_bps, limits, ${new Date(Date.now() - 2 * DAY)}
      FROM plan_versions WHERE plan_id = ${plan.id}::uuid AND version = 2`;
  assert.equal(await listed(close), 70_000, "one published ten days before the due day does not");

  // ── 6. stopped for ninety days, and the new price is sixty days old ────────
  /** On a plan whose price rose `days` ago. */
  const onRaised = async (tag, days) => {
    const { id, code } = await makePlan(tag, OLD);
    const who = await merchant(code);
    await prisma.$executeRaw`
      INSERT INTO plan_versions
             (plan_id, version, monthly_price_iqd, commission_bps, limits, created_at)
      SELECT plan_id, 2, ${NEW}::int, 200, limits || '{"max_products": 900}',
             ${new Date(Date.now() - days * DAY)}
        FROM plan_versions WHERE plan_id = ${id}::uuid AND version = 1`;
    return who;
  };
  const [stopped, late] = [await onRaised("c", 60), await onRaised("d", 8)];
  const suspendedMail = async (who) =>
    (
      await prisma.notificationOutbox.findFirstOrThrow({
        where: {
          eventType: "subscription.suspended",
          payload: { path: ["merchantId"], equals: who.merchantId },
        },
      })
    ).payload.monthlyPriceIqd;
  await stopped.setDue(-90);
  await late.setDue(-5);
  await advanceBillingStates();
  const walletOf = async (who) =>
    (await request("/merchant/finance/wallet", { token: who.token })).payload.wallet.subscription
      .dueIqd;
  const said = async (who) => [
    (await screen(who)).renewal.monthlyPriceIqd,
    await walletOf(who),
    await listed(who),
  ];
  assert.deepEqual(await said(stopped), [NEW, NEW, NEW], "one number, on every screen");
  assert.equal(await suspendedMail(stopped), NEW, "…and in the mail");
  const withPayment = (await screen(stopped)).renewal.coming;
  assert.deepEqual([withPayment.from, withPayment.paid], [null, false], "from the day he pays");
  assert.equal(
    (await stopped.pay(12)).amountIqd,
    NEW * 8,
    "a year costs eight months of it (ق-558)"
  );
  assert.deepEqual(await stopped.termsAt(), newTerms, "…and brings its limits, today");

  assert.deepEqual(await said(late), [OLD, OLD, OLD], "five days late: the price he was due at");
  const inGrace = new Date(Date.now() - 6 * DAY).toISOString();
  await late.setDue(-10);
  assert.deepEqual(await said(late), [NEW, NEW, NEW], "ten days late: a new period");
  assert.equal((await late.pay(1, inGrace)).amountIqd, OLD, "money that came inside the week");

  console.log(JSON.stringify({ suite: "renewal-terms", status: "passed" }));
} finally {
  // Off the public prices: the suites after this one read them.
  await prisma.plan.updateMany({
    where: { code: { startsWith: "rt-", endsWith: digits } },
    data: { isActive: false },
  });
  server.close();
  await prisma.$disconnect();
}
