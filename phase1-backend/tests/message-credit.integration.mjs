/**
 * ق-516, ق-517 — a merchant's message credit.
 *
 *   · each plan brings its codes every month, the free month its own number, and the terms
 *     published before the codes were named bring what the plan began with;
 *   · a code by WhatsApp takes one and one by SMS six; the month's go first, then the extra; a
 *     message that was not handed over takes nothing; two at once never take the same code;
 *   · with nothing left the order passes «unconfirmed», and no message is sent;
 *   · the extra outlives the month, the month's codes do not;
 *   · the merchant reads where each code went, by its order; another merchant reads nothing of it;
 *   · the owner adds 500 or 1,000 once the money came, once a press, at the price on his screen; it
 *     shows at the merchant and in the platform's log; a new price holds from the next sale, and a
 *     new number of SMS codes from the next message.
 *
 * Run: pnpm message-credit:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

const testId = `credit-${Date.now()}`;
process.env.CODIQ_PHONE_CODES_PROVIDER = "fake";
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "message-credit-test-secret-only-not-for-production-use"
);
const { fakeSent } = await import("../src/services/phone-codes/provider.ts");
const { balanceOf } = await import("../src/services/message-credit/balance.ts");
const { isLow } = await import("../src/services/message-credit/balance.ts");
const { lowCreditNotice } = await import("../src/services/message-credit/view.ts");
const stamp = String(Date.now()).slice(-6);
let people = 0;
/** `ends`: 99 no message reaches, 98 is not on WhatsApp (services/phone-codes/provider.ts). */
const number = (ends = "10") =>
  `077${stamp.slice(0, 4)}${String((people += 1)).padStart(2, "0")}${ends}`;
const e164 = (local) => `+964${local.slice(1)}`;

async function shop(tag, n) {
  const store = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag, phone: `+96478${String(Date.now() + n).slice(-8)}` },
    password: "MessageCredit!2026",
  });
  const { merchantId } = await prisma.store.findUnique({ where: { id: store.id } });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      ...{ storeId: store.id, sku: `MC-${tag}`, name: "كوب", priceIqd: 10_000 },
      ...{ stockQuantity: 500, lowStockThreshold: 0 },
    },
  });
  return { ...store, merchantId, product };
}

function person(store, phone = number()) {
  const browser = cookieBrowser(base);
  const post = async (path, body, headers) => {
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    return browser.request(`/store/${store.slug}${path}`, { method: "POST", body, headers });
  };
  const ask = async (channel = "whatsapp") =>
    (await post("/phone-codes", { phone, channel })).payload.step;
  const type = () => {
    const { code } = fakeSent.filter((one) => one.to === e164(phone)).at(-1);
    return post("/phone-codes/verify", { phone, code });
  };
  const order = async () => {
    const { payload } = await post("/cart/items", { productId: store.product.id, quantity: 1 });
    return post(
      "/checkout/guest",
      {
        ...{ cartVersion: payload.cart.version, fullName: "زينب كاظم", phone },
        address: {
          ...{ recipientName: "زينب كاظم", fullAddress: "حي الجامعة", city: "بغداد" },
          ...{ governorate: "Baghdad", phoneContact: phone },
        },
        paymentMethodCode: "cod",
      },
      { "idempotency-key": `${testId}-${phone}-order` }
    );
  };
  return { phone, ask, type, order };
}

const left = async (store) => {
  const { monthly, extra } = await balanceOf(prisma, store.merchantId);
  return [monthly, extra];
};
const code = (answer) => answer.payload?.error?.code;
/** The month's codes run down to `monthly`, as if other shoppers had taken them. */
async function runDown(store, monthly) {
  const [now] = await left(store);
  await prisma.messageCreditEntry.create({
    data: {
      ...{ merchantId: store.merchantId, storeId: store.id, kind: "order_code" },
      ...{ channel: "whatsapp", codeId: randomUUID(), monthlyDelta: monthly - now },
    },
  });
}

try {
  const owner = await platformOwnerToken(request, testId);
  const store = await shop("a", 0);
  const other = await shop("b", 1);

  // ── the month's codes ────────────────────────────────────────────────────
  assert.deepEqual(await left(store), [100, 0], "the free month");
  const plans = (await request("/platform/plans", { token: owner })).payload.plans;
  const sold = Object.fromEntries(plans.map((plan) => [plan.code, plan.monthlyCodes]));
  assert.deepEqual([sold.free, sold.growth, sold.pro, sold.custom], [10, 300, 900, 900]);
  const onPlan = async (planCode, endsAt = null) => {
    const plan = await prisma.plan.findUnique({ where: { code: planCode } });
    await prisma.merchantSubscription.updateMany({
      where: { merchantId: other.merchantId, status: "active" },
      data: { status: "expired" },
    });
    return prisma.merchantSubscription.create({
      data: {
        ...{ merchantId: other.merchantId, planId: plan.id, endsAt },
        startedAt: new Date(Date.now() - 60_000),
      },
    });
  };
  for (const planCode of ["free", "growth", "pro", "custom"]) {
    await onPlan(planCode);
    assert.deepEqual(await left(other), [sold[planCode], 0], planCode);
  }
  const versions = await prisma.planVersion.findMany({ where: { plan: { code: "pro" } } });
  const before = versions.find((version) => !("max_monthly_codes" in version.limits));
  const held = await onPlan("pro");
  await prisma.merchantSubscription.update({
    where: { id: held.id },
    data: { planVersionId: before.id },
  });
  assert.deepEqual(await left(other), [800, 0], "terms from before the codes were named");
  await onPlan("growth", new Date(Date.now() - 1000));
  assert.deepEqual(await left(other), [10, 0], "a free month that has ended");

  // ق-558: ten codes are a whole month of the free plan, so «nearly used up» is three.
  const low = (allowance, left) => isLow({ allowance, left });
  assert.deepEqual([low(10, 10), low(10, 4), low(10, 3)], [false, false, true]);
  assert.deepEqual([low(100, 11), low(100, 10), low(900, 90)], [false, true, true]);

  // ── what a message takes ─────────────────────────────────────────────────
  const zainab = person(store);
  assert.equal(await zainab.ask(), "code");
  assert.deepEqual(await left(store), [99, 0], "one by WhatsApp");
  assert.equal(await zainab.ask("sms"), "code");
  assert.deepEqual(await left(store), [93, 0], "six by SMS");
  assert.equal((await zainab.type()).status, 200);
  const placed = await zainab.order();
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  assert.deepEqual(await left(store), [93, 0], "a known device takes nothing");

  const unreachable = person(store, number("99"));
  assert.deepEqual([await unreachable.ask(), await unreachable.ask("sms")], ["channel", "none"]);
  assert.deepEqual(await left(store), [93, 0], "what was not handed over came back");
  assert.deepEqual(await left(other), [10, 0], "another merchant's is his own");

  // ── the owner's sale ─────────────────────────────────────────────────────
  const sell = (body) =>
    request("/platform/message-credit/topups", { method: "POST", token: owner, body });
  const sale = {
    ...{ merchantId: store.merchantId, units: 500, priceIqd: 15_000 },
    ...{ paymentReceived: true, requestId: randomUUID() },
  };
  assert.equal((await sell({ ...sale, paymentReceived: false })).status, 422, "no money, no codes");
  assert.equal((await sell({ ...sale, units: 700 })).status, 422);
  assert.equal(code(await sell({ ...sale, priceIqd: 14_000 })), "PRICE_CHANGED");
  const byMerchant = await request("/platform/message-credit/topups", {
    ...{ method: "POST", token: store.token, body: sale },
  });
  assert.ok([401, 403].includes(byMerchant.status), "nobody sells to himself");
  assert.deepEqual(await left(store), [93, 0]);
  const presses = await Promise.all([sell(sale), sell(sale)]);
  assert.deepEqual(
    presses.map((one) => one.status),
    [201, 201]
  );
  assert.deepEqual(await left(store), [93, 500], "two presses, one sale");
  const logged = await prisma.platformAuditEvent.findMany({
    where: { action: "message_credit_added", entityId: store.merchantId },
  });
  assert.deepEqual(
    logged.map((row) => row.metadata),
    [{ units: 500, amountIqd: 15_000 }]
  );

  // ── a new price is the next sale's, new SMS codes the next message's ─────
  const { settings } = (await request("/platform/message-credit", { token: owner })).payload;
  assert.deepEqual(settings, {
    ...{ packPriceIqd: 15_000, smsUnits: 6, trialCodes: 100, startGiftCodes: 50 },
    ...{ whatsappCostIqd: null, smsCostIqd: null },
  });
  const write = (change, token = owner) =>
    request("/platform/message-credit/settings", {
      ...{ method: "PUT", token, body: { ...settings, ...change } },
    });
  assert.ok([401, 403].includes((await write({}, store.token)).status));
  assert.equal((await write({ packPriceIqd: 0 })).status, 422);
  assert.equal((await write({ packPriceIqd: 20_000, smsUnits: 4, trialCodes: 90 })).status, 200);
  assert.deepEqual(await left(store), [83, 500], "ten codes fewer in the free month");
  const larger = { ...sale, units: 1000, priceIqd: 40_000, requestId: randomUUID() };
  assert.equal((await sell(larger)).status, 201);
  const topups = (await request("/platform/message-credit/topups?limit=2", { token: owner }))
    .payload.topups;
  assert.deepEqual(
    topups.map(({ units, amountIqd, merchantName }) => [units, amountIqd, merchantName]),
    [
      [1000, 40_000, "تاجر a"],
      [500, 15_000, "تاجر a"],
    ],
    "what was sold keeps its price"
  );
  const listed = await request("/platform/message-credit/merchants?q=" + `${testId}.a`, {
    token: owner,
  });
  assert.deepEqual(
    listed.payload.merchants.map((row) => [row.name, row.left, row.isTrial]),
    [["تاجر a", 1583, true]]
  );

  // ── the month's first, then the extra; and the month's end ───────────────
  await runDown(store, 1);
  const hasan = person(store);
  assert.equal(await hasan.ask("sms"), "code");
  assert.deepEqual(await left(store), [0, 1497], "one of the month's and three of the extra");
  const nextMonth = new Date(Date.now() + 32 * 86_400_000);
  const then = await balanceOf(prisma, store.merchantId, nextMonth);
  assert.equal(then.extra, 1497, "the extra waits");
  assert.equal(then.monthly, then.allowance, "the month begins full");
  await write({});

  // ── where it went ────────────────────────────────────────────────────────
  const read = (path, token = store.token) => request(`/merchant/message-credit${path}`, { token });
  const mine = (await read("")).payload;
  assert.deepEqual(
    [mine.allowance, mine.monthly, mine.extra, mine.left, mine.low, mine.costs, mine.sending],
    [100, 10, 1497, 1507, false, { whatsapp: 1, sms: 6 }, true]
  );
  assert.ok(new Date(mine.renewsAt) > new Date());
  const { entries } = (await read("/entries")).payload;
  const facts = entries.map((line) => [line.kind, line.channel, line.units, line.orderNumber]);
  const { orderNumber } = placed.payload.order;
  assert.deepEqual(facts, [
    ["order_code", "sms", -4, null],
    ["order_code", "whatsapp", -82, null],
    ["topup", null, 1000, null],
    ["topup", null, 500, null],
    ["order_code", "sms", -6, orderNumber],
    ["order_code", "whatsapp", -1, orderNumber],
  ]);
  const onlySms = (await read("/entries?channel=sms&limit=1")).payload;
  assert.deepEqual([onlySms.entries.length, onlySms.entries[0].units], [1, -4]);
  const next = (await read(`/entries?channel=sms&limit=1&cursor=${onlySms.nextCursor}`)).payload;
  assert.deepEqual([next.entries.map((line) => line.units), next.nextCursor], [[-6], null]);
  assert.deepEqual((await read("/entries", other.token)).payload.entries, [], "his alone");

  // ── two at once, and nothing left ────────────────────────────────────────
  const poor = await shop("c", 2);
  await runDown(poor, 29);
  assert.equal(await lowCreditNotice(poor.merchantId), null);
  await runDown(poor, 1);
  assert.deepEqual(await lowCreditNotice(poor.merchantId), { left: 1 });
  const [first, second] = [person(poor), person(poor)];
  const steps = await Promise.all([first.ask(), second.ask()]);
  assert.deepEqual(steps.sort(), ["channel", "code"], "one code is taken once");
  assert.deepEqual(await left(poor), [0, 0]);
  const late = person(poor);
  const count = fakeSent.length;
  const passed = await late.order();
  assert.equal(passed.status, 201, "selling does not stop: " + JSON.stringify(passed.payload));
  const mark = await prisma.orderPhoneCheck.findUnique({
    where: { orderId: passed.payload.order.id },
  });
  assert.equal(mark.result, "unconfirmed");
  assert.equal(fakeSent.length, count, "and nothing was sent");
  const [paid] = [first, second].filter((one) => fakeSent.some((m) => m.to === e164(one.phone)));
  assert.equal(code(await paid.order()), "PHONE_CODE_REQUIRED", "his code is on its way");
  assert.equal((await paid.type()).status, 200);
  assert.equal((await paid.order()).status, 201);

  // Three codes and a number that is not on WhatsApp: SMS costs six, so his order passes too.
  const three = await shop("d", 3);
  await runDown(three, 3);
  const sms = person(three, number("98"));
  assert.deepEqual([await sms.ask(), await sms.ask("sms")], ["channel", "none"]);
  assert.equal((await sms.order()).status, 201);
  assert.deepEqual(await left(three), [3, 0]);

  // ── a line is written once ───────────────────────────────────────────────
  await assert.rejects(
    prisma.messageCreditEntry.updateMany({
      where: { merchantId: store.merchantId },
      data: { extraDelta: 9 },
    })
  );
  delete process.env.CODIQ_PHONE_CODES_PROVIDER;
  assert.equal(await lowCreditNotice(poor.merchantId), null, "nothing sent, nothing to warn of");
  assert.equal((await read("")).payload.sending, false);

  console.log("message-credit integration passed");
} finally {
  await prisma.platformSetting.deleteMany({ where: { key: "message_credit" } });
  server.close();
  await prisma.$disconnect();
}
