/**
 * ق-519 (ق-448) — a store's customer signs in by a code, to his number or his email.
 *
 *   1. With nothing that sends a code there is none to ask for, and the number with its password
 *      opens as before.
 *   2. A guest of this store enters by a code to his number: his orders here, none of another
 *      store's; his first order on that device asks for no other code; the store's credit pays.
 *   3. Another person's number opens nothing: the same answers, no message, no charge.
 *   4. Five wrong tries; a code for an order, or of another store, opens nothing.
 *   5. «نسيت كلمة المرور»: the code and a new password; the old one and every session end.
 *   6. A row somebody else opened with his number comes to him without what that somebody put on it.
 *   7. Email: no password opens it before a code confirmed it; the code does; and an address
 *      somebody typed on a number its holder confirmed later opens nothing until he confirms it.
 *   8. With the merchant's credit spent, the way by phone closes and the password stays.
 *   9. ق-568: his basket here and the one he filled as a guest hold more than 99 between them: he
 *      signs in, and the line holds 99.
 *
 * Run: pnpm customer-sign-in:test
 */
import assert from "node:assert/strict";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const testId = `signin-${Date.now()}`;
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.example";
const PROVIDERS = ["CODIQ_PHONE_CODES_PROVIDER", "CODIQ_SMTP_HOST", "CODIQ_RESEND_API_KEY"];
for (const name of PROVIDERS) delete process.env[name];
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "customer-sign-in-test-secret-only-not-for-production"
);
const { fakeSent } = await import("../src/services/phone-codes/provider.ts");
const { balanceOf } = await import("../src/services/message-credit/balance.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

const stamp = String(Date.now()).slice(-6);
const number = (n) => `077${stamp}${n}0`;
const e164 = (local) => `+964${local.slice(1)}`;
const mailOf = (name) => `${testId}-${name}@codiq.test`;
const OLD = "CustomerSignIn!2026old";
const NEW = "CustomerSignIn!2026new";
const codeOf = (answer) => [answer.status, answer.payload?.error?.code];
const forgetLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const other = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

async function until(read, count) {
  for (let tries = 0; tries < 50; tries += 1) {
    const found = await read();
    if (found.length >= count) return found.at(-1);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("the message did not leave");
}
const sentTo = (phone) => fakeSent.filter((one) => one.to === e164(phone));
const codeTo = async (phone, count = 1) => (await until(() => sentTo(phone), count)).code;
const mailsTo = (email) =>
  prisma.notificationOutbox.findMany({
    where: { recipient: email, eventType: "customer.email_code" },
    orderBy: { createdAt: "asc" },
  });
async function codeMailedTo(email, count = 1) {
  const row = await until(() => mailsTo(email), count);
  assert.equal(JSON.stringify(row.payload).match(/\d{6}"/), null, "the waiting message is sealed");
  const { subject, body } = await renderMessage(row);
  assert.match(subject, /رمزك في/);
  return body.match(/\d{6}/)[0];
}

async function shop(tag, n) {
  const phone = `+96478${String(Date.now() + n).slice(-8)}`;
  const store = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag, phone },
    password: "CustomerSignInStore!2026",
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      ...{ storeId: store.id, sku: `CS-${tag}`, name: "كوب", priceIqd: 10_000 },
      ...{ stockQuantity: 500, lowStockThreshold: 0 },
    },
  });
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  return { ...store, merchantId, product };
}

/** Somebody at his own browser, in one store. */
function person(store) {
  const browser = cookieBrowser(base);
  const send = async (path, body, method = "POST", headers) => {
    await forgetLimits();
    return browser.request(`/store/${store.slug}${path}`, { method, body, headers });
  };
  const order = async (phone, extra = {}) => {
    const { cart } = (await send("/cart/items", { productId: store.product.id, quantity: 1 }))
      .payload;
    const signedIn = browser.has(`codiq_customer_session_${store.slug}`);
    const address = {
      ...{ recipientName: "زينب كاظم", landmark: "حي الجامعة", city: "بغداد" },
      ...{ governorate: "Baghdad", phoneContact: phone },
    };
    const body = { cartVersion: cart.version, fullName: "زينب كاظم", phone, address, ...extra };
    const key = `${testId}-${crypto.randomUUID()}`;
    return send(
      signedIn ? "/checkout" : "/checkout/guest",
      { ...body, paymentMethodCode: "cod" },
      ...["POST", { "idempotency-key": key }]
    );
  };
  return {
    ...{ send, order },
    email: async () => (await send("/account/email", undefined, "GET")).payload,
    account: () => send("/account", undefined, "GET"),
    orders: async () =>
      (await send("/account/orders", undefined, "GET")).payload.orders?.map((o) => o.orderNumber),
    register: (phone, extra = {}) =>
      send("/account/register", { fullName: "زينب كاظم", phone, password: OLD, ...extra }),
    ask: (phone, channel = "whatsapp") => send("/account/code", { by: "phone", phone, channel }),
    enter: (phone, code, extra = {}) =>
      send("/account/enter", { by: "phone", phone, code: String(code), ...extra }),
    askMail: (email) => send("/account/code", { by: "email", email }),
    enterMail: (email, code, extra = {}) =>
      send("/account/enter", { by: "email", email, code: String(code), ...extra }),
    password: (phone, password) => send("/account/login", { phone, password }),
    mailPassword: (email, password) => send("/account/login/email", { email, password }),
  };
}
const rowIn = (store, phone) =>
  prisma.customer.findFirst({ where: { storeId: store.id, phoneNormalized: e164(phone) } });

try {
  const store = await shop("a", 1);
  const elsewhere = await shop("b", 2);

  // ── 1. nothing sends ─────────────────────────────────────────────────────
  const early = person(store);
  const ways = async () => (await early.send("/account/ways", undefined, "GET")).payload.codes;
  assert.deepEqual(await ways(), { phone: false, email: false });
  assert.deepEqual(codeOf(await early.ask(number(0))), [409, "CODES_NOT_SENT"]);
  assert.deepEqual(codeOf(await early.askMail(mailOf("none"))), [409, "CODES_NOT_SENT"]);
  const placed = await person(store).order(number(1));
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  assert.equal((await person(elsewhere).order(number(1))).status, 201);
  assert.equal((await early.register(number(2), { email: mailOf("two") })).status, 201);
  assert.equal((await person(store).password(number(2), OLD)).status, 200);

  process.env.CODIQ_PHONE_CODES_PROVIDER = "fake";
  process.env.CODIQ_SMTP_HOST = "127.0.0.1";
  process.env.CODIQ_SMTP_FROM = "no-reply@codiq.test";
  assert.deepEqual(await ways(), { phone: true, email: true });

  // ── 2. his number, his orders here ───────────────────────────────────────
  const zainab = person(store);
  const before = await balanceOf(prisma, store.merchantId);
  const asked = await zainab.ask(number(1));
  assert.deepEqual([asked.status, asked.payload], [202, { minutes: 10, resendAfterSeconds: 45 }]);
  const code = await codeTo(number(1));
  assert.deepEqual(codeOf(await zainab.enter(number(1), other(code))), [422, "CODE_WRONG"]);
  const entered = await zainab.enter(number(1), code);
  assert.equal(entered.status, 200, JSON.stringify(entered.payload));
  assert.deepEqual(await zainab.orders(), [placed.payload.order.orderNumber], "this store's only");
  assert.deepEqual(codeOf(await zainab.enter(number(1), code)), [410, "CODE_EXPIRED"], "once");
  const again = await zainab.order(number(1));
  assert.equal(again.status, 201, "no second code: " + JSON.stringify(again.payload));
  assert.equal((await balanceOf(prisma, store.merchantId)).left, before.left - 1);
  const spent = await request("/merchant/message-credit/entries", { token: store.token });
  assert.deepEqual(
    spent.payload.entries.map((line) => [line.kind, line.units, line.orderNumber]),
    [["sign_in_code", -1, null]]
  );
  const own = await zainab.send("/account/password", { password: OLD });
  assert.equal(own.status, 200, "he may choose a password");

  // ── 3. nobody's, and somebody else's ─────────────────────────────────────
  const stranger = person(store);
  assert.deepEqual((await stranger.ask(number(3))).payload, asked.payload);
  assert.deepEqual(codeOf(await stranger.ask(number(3))), [429, "CODE_TOO_SOON"]);
  assert.deepEqual(codeOf(await stranger.enter(number(3), "123456")), [422, "CODE_WRONG"]);
  assert.equal((await stranger.account()).status, 401);
  assert.deepEqual((await stranger.askMail(mailOf("nobody"))).payload, asked.payload);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(sentTo(number(3)).length + (await mailsTo(mailOf("nobody"))).length, 0);
  assert.equal((await balanceOf(prisma, store.merchantId)).left, before.left - 1);

  // ── 4. five tries; one store; one purpose ────────────────────────────────
  await stranger.ask(number(2));
  const guessed = await codeTo(number(2));
  for (let tries = 1; tries < 5; tries += 1)
    assert.deepEqual(codeOf(await stranger.enter(number(2), other(guessed))), [422, "CODE_WRONG"]);
  for (const typed of [other(guessed), guessed])
    assert.deepEqual(codeOf(await stranger.enter(number(2), typed)), [422, "CODE_SPENT"]);
  await person(elsewhere).ask(number(1));
  const theirs = await codeTo(number(1), 2);
  assert.deepEqual(codeOf(await stranger.enter(number(1), theirs)), [410, "CODE_EXPIRED"]);
  await stranger.send("/phone-codes", { phone: number(1), channel: "sms" });
  const toOrder = await codeTo(number(1), 3);
  assert.deepEqual(codeOf(await stranger.enter(number(1), toOrder)), [410, "CODE_EXPIRED"]);

  // ── 5. a forgotten password ──────────────────────────────────────────────
  const forgot = person(store);
  await forgot.ask(number(1), "sms");
  const back = await codeTo(number(1), 4);
  const weak = await forgot.enter(number(1), back, { newPassword: "123" });
  assert.deepEqual(codeOf(weak), [400, "WEAK_PASSWORD"], "and the code is not spent");
  assert.equal((await forgot.enter(number(1), back, { newPassword: NEW })).status, 200);
  assert.equal((await zainab.account()).status, 401, "every other session ended");
  assert.equal((await person(store).password(number(1), OLD)).status, 401);
  assert.equal((await person(store).password(number(1), NEW)).status, 200);

  // ── 6. what somebody else put on his number ──────────────────────────────
  const taker = person(store);
  const taken = await taker.register(number(4), { email: mailOf("taker") });
  assert.equal(taken.status, 201);
  const holder = person(store);
  await holder.ask(number(4));
  const his = await holder.enter(number(4), await codeTo(number(4)));
  assert.deepEqual([his.status, his.payload.passwordEnded], [200, true]);
  assert.equal((await taker.account()).status, 401);
  assert.equal((await person(store).password(number(4), OLD)).status, 401);
  await taker.askMail(mailOf("taker"));
  await taker.send("/account/password/reset/request", { email: mailOf("taker") });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const toTaker = await prisma.notificationOutbox.count({ where: { recipient: mailOf("taker") } });
  assert.equal(toTaker, 0, "neither a code nor a link to the address somebody put there");
  // The same by ordering: a guest's row that waited for its number's holder.
  const row = await rowIn(elsewhere, number(1));
  assert.equal(row.phoneVerifiedAt, null);
  const buyer = person(elsewhere);
  await buyer.send("/phone-codes", { phone: number(1), channel: "sms" });
  const toBuy = { phone: number(1), code: await codeTo(number(1), 5) };
  assert.equal((await buyer.send("/phone-codes/verify", toBuy)).status, 200);
  assert.equal((await buyer.order(number(1))).status, 201);
  assert.ok((await rowIn(elsewhere, number(1))).phoneVerifiedAt, "an order's code is a proof too");

  // ── 7. email ─────────────────────────────────────────────────────────────
  const byMail = person(store);
  assert.deepEqual(codeOf(await byMail.mailPassword(mailOf("two"), NEW)), [
    ...[401, "INVALID_CUSTOMER_CREDENTIALS"],
  ]);
  const unconfirmed = await byMail.mailPassword(mailOf("two"), OLD);
  assert.deepEqual(codeOf(unconfirmed), [403, "EMAIL_NOT_CONFIRMED"]);
  assert.equal(unconfirmed.payload.error.byCode, true);
  assert.equal((await byMail.askMail(mailOf("two"))).status, 202);
  const mailed = await codeMailedTo(mailOf("two"));
  assert.equal((await byMail.enterMail(mailOf("two"), mailed, { password: OLD })).status, 200);
  assert.equal((await byMail.email()).confirmed, true);
  assert.equal((await person(store).mailPassword(mailOf("two"), OLD)).status, 200, "kept");
  assert.deepEqual(codeOf(await byMail.order(number(2))), [428, "PHONE_CODE_REQUIRED"]);

  // The number's holder confirms the address from inside, and only then it opens his row.
  const inside = { storeId: store.id, phoneNormalized: e164(number(4)) };
  await prisma.customer.updateMany({ where: inside, data: { email: mailOf("four") } });
  assert.equal((await holder.email()).confirmed, false);
  await holder.send("/account/email/code");
  const confirming = await codeMailedTo(mailOf("four"));
  const wrongDoor = await person(store).enterMail(mailOf("four"), confirming);
  assert.deepEqual(codeOf(wrongDoor), [410, "CODE_EXPIRED"]);
  assert.equal((await holder.send("/account/email/confirm", { code: confirming })).status, 200);
  const later = person(store);
  await later.askMail(mailOf("four"));
  const second = await codeMailedTo(mailOf("four"), 2);
  assert.equal((await later.enterMail(mailOf("four"), second)).status, 200);
  assert.equal((await later.account()).payload.customer.phoneNormalized, e164(number(4)));

  // ── 8. no credit ─────────────────────────────────────────────────────────
  const { left } = await balanceOf(prisma, store.merchantId);
  await prisma.messageCreditEntry.create({
    data: {
      ...{ merchantId: store.merchantId, storeId: store.id, kind: "order_code" },
      ...{ channel: "sms", codeId: crypto.randomUUID(), monthlyDelta: -left },
    },
  });
  assert.deepEqual(await ways(), { phone: false, email: true });
  assert.deepEqual(codeOf(await person(store).ask(number(1))), [409, "CODES_NOT_SENT"]);
  assert.equal((await person(store).password(number(1), NEW)).status, 200);

  // ── 9. two baskets ───────────────────────────────────────────────────────
  await prisma.shoppingCart.updateMany({
    where: { storeId: store.id, ownerKind: "customer", status: "active" },
    data: { status: "expired" },
  });
  const line = { productId: store.product.id, quantity: 60 };
  for (const next of [60, 99]) {
    const guest = person(store);
    assert.equal((await guest.send("/cart/items", line)).status, 200);
    const signedIn = await guest.password(number(1), NEW);
    assert.equal(signedIn.status, 200, JSON.stringify(signedIn.payload));
    const { cart } = (await guest.send("/cart", undefined, "GET")).payload;
    assert.deepEqual(
      cart.items.map((one) => one.quantity),
      [next]
    );
  }
  console.log("customer-sign-in integration passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
