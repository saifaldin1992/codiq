/**
 * ق-409 — the account between Codiq and a merchant.
 *
 *   1. A NEGATIVE PERIOD IS A DEBT THAT MOVES ON: a settlement whose net is below zero opens the
 *      next period, in the settlement itself, in the preview and in the wallet;
 *   2. EVERY PAYMENT IS A RECORD: how much, which way, how, when and who. The same press of the
 *      button writes it once, however often it arrives;
 *   3. A payment covers the account and does not touch the settled number;
 *   4. A MISTAKE IS CORRECTED BY A ROW: the first stays, the owner alone corrects, once;
 *   5. the records refuse a change and a delete, and a settlement keeps its two balances;
 *   6. the merchant and the owner read one list, both kinds of payment in it, page by page;
 *   7. another merchant's account is never in it;
 *   8. ONE NUMBER (ق-414): the subscription due and the commission, less the market coupons Codiq
 *      bears and what it holds. A return takes back the same numbers, and what is left in his
 *      favour opens the next period as a debt does.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { pastTheOffer, planChange } from "./helpers/plan-change.js";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";

const testId = `account-${Date.now()}`;
const digits = String(Date.now()).slice(-7);
process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { server, request, prisma } = await startTestApi(
  "merchant-account-test-secret-only-not-for-production"
);
const { createTypedSession } = await import("../src/auth/identity.ts");

try {
  const owner = await platformOwnerToken(request, testId);
  const accountant = await prisma.platformStaff.create({
    data: {
      email: `${testId}.accountant@codiq.test`,
      passwordHash: "unused",
      displayName: "محاسب المنصة",
      roleCode: "accountant",
      totpSecret: "unused-in-this-suite",
      totpEnabledAt: new Date(),
    },
  });
  const accountantToken = await createTypedSession("platform_staff", accountant.id);
  const merchant = async (tag, n) => {
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96477${digits}${n}`,
      password: "MerchantAccount!2026",
    });
    const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    await pastTheOffer(prisma, merchantId);
    const makeOrder = storeOrderMaker(prisma, store.id, `${testId}-${tag}`);
    /** A finished order straight in the ledger: `held` of it is with Codiq, the rest is his. */
    const book = async (subtotalIqd, commissionIqd, held = 0) => {
      const order = await makeOrder({ status: "completed", totalIqd: subtotalIqd, subtotalIqd });
      await prisma.ledgerEntry.create({
        data: {
          merchantId,
          storeId: store.id,
          orderId: order.id,
          entryType: "order_completed",
          subtotalIqd,
          deliveryFeeIqd: 0,
          receivedByMerchantIqd: subtotalIqd - held,
          commissionIqd,
          commissionBps: 300,
          planCode: "free",
        },
      });
    };
    const wallet = async () =>
      (await request("/merchant/finance/wallet", { token: store.token })).payload.wallet;
    return { ...store, merchantId, book, wallet };
  };
  const [a, b] = [await merchant("a", 1), await merchant("b", 2)];

  // ── 1. the debt of a period opens the next ─────────────────────────────────
  const settle = async (merchantId, periodFrom, token = owner) => {
    const query = new URLSearchParams({ periodFrom, periodTo: new Date().toISOString() });
    const at = `/platform/finance/settlements/${merchantId}/preview?${query}`;
    const { preview } = (await request(at, { token })).payload;
    const made = await request("/platform/finance/settlements", {
      method: "POST",
      token,
      body: {
        merchantId,
        periodFrom: preview.periodFrom,
        periodTo: preview.periodTo,
        expectedNetPayoutIqd: preview.netPayoutIqd,
      },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    const row = await prisma.settlement.findUniqueOrThrow({
      where: { id: made.payload.settlement.id },
    });
    return {
      preview,
      id: row.id,
      periodTo: row.periodTo.toISOString(),
      balances: [row.openingBalanceIqd, row.netPayoutIqd, row.closingBalanceIqd].map(Number),
    };
  };
  const start = new Date(Date.now() - 86_400_000).toISOString();
  await a.book(100_000, 3_000);
  const first = await settle(a.merchantId, start);
  assert.deepEqual(first.balances, [0, -3_000, -3_000], "his cash orders leave the commission");
  assert.equal((await a.wallet()).openingBalanceIqd, -3_000, "the debt is still there after it");
  await a.book(50_000, 1_500);
  const second = await settle(a.merchantId, first.periodTo);
  assert.deepEqual(second.balances, [-3_000, -1_500, -4_500], "…and it opens the next period");
  assert.deepEqual(
    [second.preview.openingBalanceIqd, second.preview.closingBalanceIqd],
    [-3_000, -4_500],
    "the preview said so before it was written"
  );
  const owing = await a.wallet();
  assert.deepEqual(
    [owing.balanceIqd, owing.dueToCodiqIqd, owing.dueToMerchantIqd, owing.pending.netPayoutIqd],
    [-4_500, 4_500, 0, 0],
    "the wallet: what he owes, and nothing pending in the new period"
  );

  // ── 2. one press, one payment ──────────────────────────────────────────────
  const paymentsAt = (merchantId) => `/platform/finance/payments/${merchantId}`;
  const record = (merchantId, body, token = owner) =>
    request(paymentsAt(merchantId), { method: "POST", token, body });
  const press = {
    requestId: randomUUID(),
    direction: "from_merchant",
    amountIqd: 4_000,
    method: "zaincash",
    paidAt: new Date(Date.now() - 3_600_000).toISOString(),
    reference: "ZC-4471",
  };
  const presses = await Promise.all([
    record(a.merchantId, press, accountantToken),
    record(a.merchantId, press, accountantToken),
  ]);
  assert.deepEqual(
    presses.map((answer) => answer.status),
    [201, 201],
    JSON.stringify(presses.map((answer) => answer.payload))
  );
  assert.equal(presses[0].payload.payment.id, presses[1].payload.payment.id, "the same payment");
  assert.equal(
    await prisma.merchantPayment.count({ where: { merchantId: a.merchantId } }),
    1,
    "two arrivals of one press write one row"
  );
  assert.equal(
    await prisma.platformAuditEvent.count({
      where: { action: "merchant_payment_recorded", entityId: a.merchantId },
    }),
    1
  );
  const written = await prisma.merchantPayment.findFirstOrThrow({
    where: { merchantId: a.merchantId },
  });
  assert.deepEqual(
    [written.method, written.reference, written.recordedByLabel, written.recordedByStaffId],
    ["zaincash", "ZC-4471", "محاسب المنصة", accountant.id],
    "how it came, and who wrote it down"
  );
  assert.equal(written.paidAt.toISOString(), press.paidAt, "…and the day it came");

  // ── 3. it covers the account, not the settled number ───────────────────────
  assert.equal(presses[0].payload.openingBalanceIqd, -500);
  assert.equal((await a.wallet()).dueToCodiqIqd, 500);
  const settledRow = await prisma.settlement.findUniqueOrThrow({ where: { id: second.id } });
  assert.equal(Number(settledRow.closingBalanceIqd), -4_500, "a settlement stays as it closed");
  const third = await settle(a.merchantId, second.periodTo);
  assert.deepEqual(third.balances, [-500, 0, -500], "the next opens with what is left");
  await a.book(80_000, 2_400, 80_000);
  const held = await a.wallet();
  assert.deepEqual(
    [held.pending.heldIqd, held.balanceIqd, held.dueToMerchantIqd, held.dueToCodiqIqd],
    [80_000, 77_100, 77_100, 0],
    "an order paid online: Codiq holds it, and the old debt is taken from it"
  );

  // ── bad input ──────────────────────────────────────────────────────────────
  const refused = async (body, status, code) => {
    const answer = await record(a.merchantId, { ...press, requestId: randomUUID(), ...body });
    assert.equal(answer.status, status, JSON.stringify(answer.payload));
    assert.equal(answer.payload.error.code, code);
  };
  await refused({ amountIqd: 0 }, 422, "VALIDATION_FAILED");
  await refused({ method: "cheque" }, 422, "VALIDATION_FAILED");
  await refused({ requestId: undefined }, 422, "VALIDATION_FAILED");
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
  await refused({ paidAt: tomorrow }, 422, "INVALID_PAYMENT_DATE");
  const nobody = await record(randomUUID(), { ...press, requestId: randomUUID() });
  assert.equal(nobody.status, 404);
  const himself = await record(a.merchantId, { ...press, requestId: randomUUID() }, a.token);
  assert.ok([401, 403].includes(himself.status), "a merchant does not record his own payment");

  // ── 4. a mistake ───────────────────────────────────────────────────────────
  const fourth = await settle(a.merchantId, third.periodTo);
  assert.deepEqual(fourth.balances, [-500, 77_600, 77_100]);
  const paidOut = await record(a.merchantId, {
    requestId: randomUUID(),
    direction: "to_merchant",
    amountIqd: 77_100,
    method: "cash",
  });
  assert.equal(paidOut.payload.openingBalanceIqd, 0, "paid out: nothing between them");
  const correct = (merchantId, paymentId, token = owner) =>
    request(`${paymentsAt(merchantId)}/${paymentId}/correction`, {
      method: "POST",
      token,
      body: { reason: "انكتبت بالغلط" },
    });
  const outId = paidOut.payload.payment.id;
  const byStaff = await correct(a.merchantId, outId, accountantToken);
  assert.equal(byStaff.status, 403, "the owner alone takes a payment back");
  assert.equal((await correct(b.merchantId, outId)).status, 404, "…from the merchant it is of");
  const corrections = await Promise.all([
    correct(a.merchantId, outId),
    correct(a.merchantId, outId),
  ]);
  assert.deepEqual(corrections.map((answer) => answer.status).sort(), [201, 409], "once");
  const done = corrections.find((answer) => answer.status === 201);
  assert.equal(done.payload.openingBalanceIqd, 77_100, "the account is as it was before it");
  const again = corrections.find((answer) => answer.status === 409);
  assert.equal(again.payload.error.code, "PAYMENT_ALREADY_CORRECTED");
  assert.equal(
    Number((await prisma.merchantPayment.findUniqueOrThrow({ where: { id: outId } })).amountIqd),
    77_100,
    "the first row stays as it was written"
  );

  // ── 5. the records hold ────────────────────────────────────────────────────
  const run = (sql) => prisma.$executeRawUnsafe(sql);
  await assert.rejects(run(`UPDATE merchant_payments SET amount_iqd = 1 WHERE id = '${outId}'`));
  await assert.rejects(run(`DELETE FROM merchant_payments WHERE id = '${outId}'`));
  await assert.rejects(
    prisma.merchantPayment.create({
      data: {
        merchantId: b.merchantId,
        direction: "from_merchant",
        amountIqd: 77_100,
        method: "cash",
        paidAt: new Date(),
        requestId: randomUUID(),
        correctsId: written.id,
        recordedByLabel: "x",
        recordedByStaffId: accountant.id,
      },
    }),
    /CODIQ_PAYMENT_CORRECTION/,
    "a correction is the same money, the other way, of the same merchant"
  );
  await assert.rejects(
    run(`UPDATE settlements SET opening_balance_iqd = 0 WHERE id = '${second.id}'`)
  );

  // ── 6. one list ────────────────────────────────────────────────────────────
  const moved = await request(`/platform/merchants/${a.merchantId}/subscription`, {
    method: "PUT",
    token: owner,
    body: await planChange(prisma, a.merchantId, { planCode: "growth", paymentReceived: true }),
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  const listed = await request("/merchant/finance/payments", { token: a.token });
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));
  assert.deepEqual(
    listed.payload.payments.map((row) => [row.kind, row.direction, row.amountIqd]),
    [
      ["subscription", "from_merchant", 45_000],
      ["account", "to_merchant", 77_100],
      ["account", "from_merchant", 4_000],
    ],
    "newest first, the plan's payment beside the account's; the correction is on its payment"
  );
  assert.deepEqual(
    listed.payload.payments.map((row) => row.correctedAt !== null),
    [false, true, false]
  );
  const ownerView = await request(paymentsAt(a.merchantId), { token: accountantToken });
  assert.deepEqual(ownerView.payload.payments, listed.payload.payments, "both read one history");
  const pages = [];
  let cursor = null;
  do {
    const query = new URLSearchParams({ limit: "1", ...(cursor ? { cursor } : {}) });
    const page = (await request(`/merchant/finance/payments?${query}`, { token: a.token })).payload;
    pages.push(...page.payments.map((row) => row.id));
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(
    pages,
    listed.payload.payments.map((row) => row.id),
    "page by page, each payment once"
  );

  // ── 7. his alone ───────────────────────────────────────────────────────────
  const other = await request("/merchant/finance/payments", { token: b.token });
  assert.deepEqual(other.payload.payments, []);
  assert.equal((await b.wallet()).balanceIqd, 0);

  // ── 8. one number ──────────────────────────────────────────────────────────
  const c = await merchant("c", 3);
  const parts = async () => {
    const { pending, balanceIqd, subscription, dueToCodiqIqd, dueToMerchantIqd } = await c.wallet();
    return {
      commission: pending.commissionIqd,
      coupons: pending.platformDiscountIqd,
      account: balanceIqd,
      plan: subscription.dueIqd,
      heOwes: dueToCodiqIqd,
      owedToHim: dueToMerchantIqd,
    };
  };
  // A market coupon in a shopper's wallet: 5,000 off, and Codiq bears it.
  const shopper = await prisma.shopper.create({
    data: { phoneNormalized: `+96478${digits}9`, fullName: "متسوق" },
  });
  const coupon = await prisma.platformCoupon.create({
    data: {
      code: `ACC${digits}`,
      title: "خصم السوق",
      kind: "fixed",
      amountOffIqd: 5_000,
      startsAt: new Date(start),
      endsAt: new Date(Date.now() + 86_400_000),
      wallet: { create: [{ shopperId: shopper.id, source: "claimed" }] },
    },
    select: { wallet: { select: { id: true } } },
  });
  const makeMarketOrder = storeOrderMaker(prisma, c.id, `${testId}-market`);
  const marketOrder = async () => {
    const order = await makeMarketOrder({
      status: "out_for_delivery",
      viaMarket: true,
      paymentMethodCode: "cod",
      subtotalIqd: 30_000,
      deliveryFeeIqd: 3_000,
      platformDiscountIqd: 5_000,
      platformCouponWalletId: coupon.wallet[0].id,
      totalIqd: 28_000,
    });
    const step = (toStatus, expectedVersion) =>
      request(`/merchant/stores/${c.slug}/orders/${order.id}/status`, {
        method: "POST",
        token: c.token,
        body: { toStatus, expectedVersion, returnReason: "other" },
      });
    assert.equal((await step("completed", order.version)).status, 200);
    return () => step("returned", order.version + 1);
  };
  const even = { commission: 0, coupons: 0, account: 0, plan: 0, heOwes: 0, owedToHim: 0 };
  assert.deepEqual(await parts(), even);
  const giveBack = await marketOrder();
  const oneOrder = { ...even, commission: 900, coupons: 5_000, account: 4_100, owedToHim: 4_100 };
  assert.deepEqual(await parts(), oneOrder, "3% of 30,000 is his to pay, and the coupon is his");
  assert.equal((await giveBack()).status, 200);
  assert.deepEqual(await parts(), even, "a return takes back the same numbers");
  await marketOrder();
  await request(`/platform/merchants/${c.merchantId}/subscription`, {
    method: "PUT",
    token: owner,
    body: await planChange(prisma, c.merchantId, { planCode: "growth", paymentReceived: false }),
  });
  assert.deepEqual(
    await parts(),
    { ...oneOrder, plan: 45_000, heOwes: 40_900, owedToHim: 0 },
    "the plan is due: 45,000 and 900, less 5,000"
  );
  const home = await request(`/merchant/stores/${c.slug}/dashboard/home`, { token: c.token });
  const desk = await request(paymentsAt(c.merchantId), { token: accountantToken });
  const now = {
    dueToCodiqIqd: 40_900,
    dueToMerchantIqd: 0,
    subscriptionDueIqd: 45_000,
    balanceIqd: 4_100,
  };
  assert.deepEqual(home.payload.home.wallet, now, "his home reads it");
  assert.deepEqual(desk.payload.account, now, "…and so does whoever records his payment");
  const closed = await settle(c.merchantId, start);
  assert.deepEqual(closed.balances, [0, 4_100, 4_100]);
  assert.deepEqual(
    await parts(),
    { ...even, account: 4_100, plan: 45_000, heOwes: 40_900 },
    "the period is closed, and what was his opens the next"
  );

  console.log(JSON.stringify({ suite: "merchant-account", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
