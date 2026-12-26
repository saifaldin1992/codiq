/**
 * ق-518 (ق-389) — the market's account stands on the phone number.
 *
 *   1. While nothing sends codes: signing up wants an email, as before, and there is no recovery
 *      by code.
 *   2. With codes: an account with no email signs up; «نسيت» sends a code to its number; the code
 *      and a new password open it, the old password and every other session end, and the number is
 *      confirmed.
 *   3. A number with no account is answered the same at every step, and no message goes out.
 *   4. A weak password does not spend the code; five wrong tries do; a code for an order does not
 *      open an account.
 *   5. A number somebody else typed comes back to its holder without the address that somebody
 *      put on it; a confirmed one keeps its address.
 *   6. An address is removed only from an account its confirmed number recovers.
 *   7. After seven days a number is free when its account confirmed nothing and has nothing in it.
 *   8. The owner — alone — frees one that is not confirmed at once, and it is written down.
 *
 * Run: pnpm market-number:test
 */
import assert from "node:assert/strict";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken, supervisorToken } from "./helpers/platform-owner.mjs";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";

const testId = `mnum${Date.now().toString(36)}`;
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.example";
process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
delete process.env.CODIQ_PHONE_CODES_PROVIDER;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "market-number-test-secret-only-not-for-production-use"
);
const { fakeSent } = await import("../src/services/phone-codes/provider.ts");
const { freeUnclaimedNumbers } = await import("../src/modules/customer-erasure/unclaimed.ts");

const stamp = String(Date.now()).slice(-6);
const number = (n) => `077${stamp}${n}0`;
const e164 = (local) => `+964${local.slice(1)}`;
const OLD = "MarketNumber!2026old";
const NEW = "MarketNumber!2026new";
const codeOf = (answer) => [answer.status, answer.payload?.error?.code];
const forgetLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const rowOf = (phone) => prisma.shopper.findUnique({ where: { phoneNormalized: e164(phone) } });
const sentTo = (phone) => fakeSent.filter((one) => one.to === e164(phone));

function visitor() {
  const browser = cookieBrowser(base);
  const send = async (path, body, method = "POST") => {
    await forgetLimits();
    return browser.request(path, { method, body });
  };
  return {
    send,
    me: async () => (await browser.request("/market/me")).payload.shopper,
    signUp: (phone, extra = {}) =>
      send("/market/auth/register", { phone, fullName: "زينب كاظم", password: OLD, ...extra }),
    signIn: (phone, password) => send("/market/auth/login", { phone, password }),
    ask: (phone, channel = "whatsapp") => send("/market/auth/recovery/code", { phone, channel }),
    recover: (phone, code, password = NEW) =>
      send("/market/auth/recovery", { phone, code: String(code), password }),
  };
}

/** The message leaves after the answer: wait for the `count`-th one. */
async function codeTo(phone, count = 1) {
  for (let tries = 0; tries < 50 && sentTo(phone).length < count; tries += 1)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(sentTo(phone).length, count, `${count} message(s) to ${phone}`);
  return sentTo(phone).at(-1).code;
}
const other = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const aged = (phone, days) =>
  prisma.$executeRaw`UPDATE shoppers SET created_at = created_at - make_interval(days => ${days}::int)
                      WHERE phone_normalized = ${e164(phone)}`;

try {
  // ── 1. no sender ─────────────────────────────────────────────────────────
  const early = visitor();
  assert.deepEqual(codeOf(await early.signUp(number(0))), [422, "SHOPPER_EMAIL_REQUIRED"]);
  assert.deepEqual(codeOf(await early.ask(number(0))), [409, "PHONE_CODES_OFF"]);
  assert.equal((await early.send("/market/me", undefined, "GET")).payload.codesByPhone, false);

  process.env.CODIQ_PHONE_CODES_PROVIDER = "fake";

  // ── 2. no email, and the password comes back by a code ───────────────────
  const zainab = visitor();
  assert.equal((await zainab.send("/market/me", undefined, "GET")).payload.codesByPhone, true);
  const made = await zainab.signUp(number(1), { email: "" });
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  assert.equal((await rowOf(number(1))).email, null);
  const newPhone = visitor(); // she is on another device, and forgot it
  const asked = await newPhone.ask(number(1));
  assert.deepEqual(asked.payload, { step: "code", minutes: 10, resendAfterSeconds: 45 });
  const code = await codeTo(number(1));
  assert.deepEqual(codeOf(await newPhone.ask(number(1))), [429, "CODE_TOO_SOON"]);
  assert.deepEqual(codeOf(await newPhone.recover(number(1), other(code))), [422, "CODE_WRONG"]);
  assert.deepEqual(codeOf(await newPhone.recover(number(1), code, "123")), [400, "WEAK_PASSWORD"]);
  const back = await newPhone.recover(number(1), code);
  assert.equal(back.status, 200, JSON.stringify(back.payload));
  assert.equal((await newPhone.me()).phone, e164(number(1)), "signed in");
  assert.equal((await zainab.send("/market/me", undefined, "GET")).status, 401, "others ended");
  assert.equal((await visitor().signIn(number(1), OLD)).status, 401);
  assert.equal((await visitor().signIn(number(1), NEW)).status, 200);
  assert.ok((await rowOf(number(1))).phoneVerifiedAt, "the number is confirmed");
  assert.deepEqual(codeOf(await newPhone.recover(number(1), code)), [410, "CODE_EXPIRED"], "once");

  // ── 3. nobody's number ───────────────────────────────────────────────────
  const stranger = visitor();
  assert.deepEqual((await stranger.ask(number(2))).payload, asked.payload);
  assert.deepEqual(codeOf(await stranger.ask(number(2))), [429, "CODE_TOO_SOON"]);
  assert.deepEqual(codeOf(await stranger.recover(number(2), "123456")), [422, "CODE_WRONG"]);
  assert.equal(sentTo(number(2)).length, 0, "and nothing is sent to it");

  // ── 4. five tries, and one purpose ───────────────────────────────────────
  assert.equal((await visitor().signUp(number(3))).status, 201);
  await stranger.ask(number(3));
  const spent = await codeTo(number(3));
  for (let tries = 1; tries < 5; tries += 1)
    assert.deepEqual(codeOf(await stranger.recover(number(3), other(spent))), [422, "CODE_WRONG"]);
  for (const typed of [other(spent), spent])
    assert.deepEqual(codeOf(await stranger.recover(number(3), typed)), [422, "CODE_SPENT"]);
  const buyer = visitor();
  await buyer.signUp(number(4));
  await buyer.send("/market/me/phone-code", { channel: "whatsapp" });
  assert.deepEqual(
    codeOf(await stranger.recover(number(4), await codeTo(number(4)))),
    [410, "CODE_EXPIRED"],
    "a code for an order opens no account"
  );

  // ── 5. what somebody else put on it ──────────────────────────────────────
  const takenBy = visitor();
  await takenBy.signUp(number(5), { email: `${testId}-taken@codiq.test` });
  await prisma.shopper.update({
    where: { phoneNormalized: e164(number(5)) },
    data: { emailVerifiedAt: new Date() },
  });
  const holder = visitor();
  await holder.ask(number(5), "sms");
  assert.equal((await holder.recover(number(5), await codeTo(number(5)))).status, 200);
  assert.equal((await rowOf(number(5))).email, null, "that address no longer recovers it");
  const mine = `${testId}-mine@codiq.test`;
  const profile = { fullName: "علي حسن", gender: null, interests: [] };
  assert.equal((await holder.send("/market/me", { ...profile, email: mine }, "PUT")).status, 200);
  await prisma.$executeRaw`UPDATE phone_codes SET created_at = created_at - interval '2 minutes'
                            WHERE destination = ${e164(number(5))}`;
  const again = visitor();
  await again.ask(number(5), "sms");
  assert.equal((await again.recover(number(5), await codeTo(number(5), 2), OLD)).status, 200);
  assert.equal((await rowOf(number(5))).email, mine, "his own stays");

  // ── 6. removing an address ───────────────────────────────────────────────
  const plain = { ...profile, email: null };
  assert.equal((await again.send("/market/me", plain, "PUT")).status, 200, "the number recovers");
  const unconfirmed = visitor();
  await unconfirmed.signUp(number(6), { email: `${testId}-six@codiq.test` });
  assert.deepEqual(codeOf(await unconfirmed.send("/market/me", plain, "PUT")), [
    422,
    "SHOPPER_EMAIL_REQUIRED",
  ]);
  assert.equal((await buyer.send("/market/me", plain, "PUT")).status, 200, "none to remove");

  // ── 7. seven days ────────────────────────────────────────────────────────
  const store = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag: "a", phone: `+96478${String(Date.now()).slice(-8)}` },
    password: "MarketNumber!2026shop",
  });
  await visitor().signUp(number(7));
  const orderOf = async (phone) => {
    const { id: shopperId } = await rowOf(phone);
    const customer = await prisma.customer.create({
      data: {
        ...{ storeId: store.id, shopperId, fullName: "زينب", isGuest: true },
        ...{ phone: e164(phone), phoneNormalized: null },
      },
    });
    await storeOrderMaker(prisma, store.id, testId)({ customerId: customer.id, status: "new" });
  };
  await orderOf(number(7));
  // 4 bought nothing and confirmed nothing; 7 has an order; 5 confirmed its number.
  for (const n of [4, 5, 7]) await aged(number(n), 8);
  await aged(number(6), 6);
  await prisma.shopper.update({
    where: { phoneNormalized: e164(number(3)) },
    data: { email: `${testId}-three@codiq.test`, emailVerifiedAt: new Date() },
  });
  await aged(number(3), 8);
  const { numbersFreed } = await freeUnclaimedNumbers();
  assert.ok(numbersFreed >= 1);
  assert.equal(await rowOf(number(4)), null, "4 is free");
  for (const n of [3, 5, 6, 7]) assert.ok(await rowOf(number(n)), `${n} is kept`);
  assert.equal((await buyer.send("/market/me", undefined, "GET")).status, 401);
  assert.equal((await visitor().signUp(number(4))).status, 201, "and its holder signs up");

  // ── 8. the owner's hand ──────────────────────────────────────────────────
  const owner = await platformOwnerToken(request, testId);
  const free = (token, phone) =>
    request("/platform/customers/free-number", {
      ...{ method: "POST", token, body: { phone: e164(phone) } },
    });
  const listed = async (phone) =>
    (await request(`/platform/customers?q=${phone}`, { token: owner })).payload.customers[0];
  assert.equal((await free(await supervisorToken(prisma, testId), number(3))).status, 403);
  assert.equal((await free(store.token, number(3))).status, 403);
  for (const [n, freeable] of [
    [3, true],
    [5, false],
    [7, false],
  ])
    assert.equal((await listed(number(n))).numberFreeable, freeable, `row ${n}`);
  for (const n of [5, 7, 9])
    assert.deepEqual(codeOf(await free(owner, number(n))), [409, "NUMBER_NOT_FREEABLE"]);
  const { id } = await rowOf(number(3));
  assert.equal((await free(owner, number(3))).status, 200);
  assert.equal(await rowOf(number(3)), null);
  const written = await prisma.platformAuditEvent.findFirstOrThrow({ where: { entityId: id } });
  assert.equal(written.action, "market_number_freed");
  assert.ok(!JSON.stringify(written).includes(stamp), "without the number itself");

  console.log(JSON.stringify({ suite: "market-number", status: "passed" }));
} finally {
  await prisma.$disconnect();
  server.close();
}
