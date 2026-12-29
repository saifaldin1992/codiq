/**
 * ق-515 — a shopper's number is confirmed by a code before his first order.
 *
 *   · while no sender is tied, an order passes as before and carries no mark;
 *   · with one: a new number waits for the code and nothing of its order is written; the code read
 *     back, the order passes «confirmed»; the same device is not asked again in this store, and
 *     another device, another number and another store are;
 *   · a code is read once, by five tries, within ten minutes, and its purpose is one place;
 *   · a number no message reaches passes «unconfirmed»: selling does not stop;
 *   · the number's owner says «ليس لي» from the link in the store's message: the store sees it, he
 *     is written to no more, and the order is off his record. «لي» wants the code;
 *   · the landing form and the signed-in checkout ask as well; the market asks once for all of it;
 *   · ق-555: the codes of one purpose are not another's to spend, and when the codes of a number,
 *     an address or a store are spent the order passes «unconfirmed» and nothing more is sent.
 *
 * Run: pnpm phone-codes:test
 */
import assert from "node:assert/strict";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantOrders, merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const testId = `codes-${Date.now()}`;
const PUBLIC = "https://codiq.example";
process.env.CODIQ_PUBLIC_BASE_URL = PUBLIC;
delete process.env.CODIQ_PHONE_CODES_PROVIDER;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "phone-codes-test-secret-only-not-for-production-use"
);
let limitsKept = false;
const forgetLimits = async () =>
  limitsKept || (await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits"));
const stamp = String(Date.now()).slice(-6);
/** `ends` picks what the test sender does with it (services/phone-codes/provider.ts). */
const number = (n, ends = "10") => `077${stamp.slice(0, 5)}${n}${ends}`;
const e164 = (local) => `+964${local.slice(1)}`;

async function shop(tag, n) {
  const phone = `+96478${String(Date.now() + n).slice(-8)}`;
  const store = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag, phone },
    password: "PhoneCodesPass!2026",
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      ...{ storeId: store.id, sku: `PC-${tag}`, name: "كوب", priceIqd: 10_000 },
      ...{ stockQuantity: 500, lowStockThreshold: 0, landingEnabled: true },
    },
    include: { variants: { select: { id: true } } },
  });
  return { ...store, product };
}

/** A person at his own browser: he fills a cart and orders, or asks for a code and types it. */
function person(store, phone, address = "203.0.113.1") {
  const browser = cookieBrowser(base);
  let presses = 0;
  const post = async (path, body, more) => {
    await forgetLimits();
    const headers = { "x-forwarded-for": address, ...more };
    return browser.request(`/store/${store.slug}${path}`, { method: "POST", body, headers });
  };
  const home = {
    ...{ recipientName: "زينب كاظم", fullAddress: "حي الجامعة", city: "بغداد" },
    ...{ governorate: "Baghdad", phoneContact: phone },
  };
  const order = async (key = `${testId}-${phone}-${(presses += 1)}`) => {
    let cart = (await browser.request(`/store/${store.slug}/cart`)).payload.cart;
    if (!cart?.items?.length)
      cart = (await post("/cart/items", { productId: store.product.id, quantity: 1 })).payload.cart;
    // His first order signed him in (ق-464): from then on he orders as himself.
    const own = browser.has(`codiq_customer_session_${store.slug}`);
    return post(
      own ? "/checkout" : "/checkout/guest",
      {
        ...{ cartVersion: cart.version, fullName: "زينب كاظم", phone, address: home },
        paymentMethodCode: "cod",
      },
      { "idempotency-key": key }
    );
  };
  return { browser, post, address: home, order, phone };
}

const code = (answer) => answer.payload?.error?.code;
const orders = (store) => prisma.storeOrder.count({ where: { storeId: store.id } });
const checkOf = (order) => prisma.orderPhoneCheck.findUnique({ where: { orderId: order.id } });

try {
  const store = await shop("a", 0);
  const other = await shop("b", 1);

  // ── no sender: as before ─────────────────────────────────────────────────
  const early = await person(store, number(0)).order();
  assert.equal(early.status, 201, JSON.stringify(early.payload));
  assert.equal(await prisma.storeOrder.count({ where: { id: early.payload.order.id } }), 1);

  process.env.CODIQ_PHONE_CODES_PROVIDER = "fake";

  // ── a new number waits, and nothing of it is written ─────────────────────
  const zainab = person(store, number(1));
  const waits = await zainab.order();
  assert.equal(waits.status, 428, JSON.stringify(waits.payload));
  assert.equal(code(waits), "PHONE_CODE_REQUIRED");
  assert.equal(await orders(store), 1, "no order");
  assert.equal(
    await prisma.customer.count({ where: { storeId: store.id, phoneNormalized: e164(number(1)) } }),
    0,
    "no customer either"
  );
  assert.equal(await checkOf(early.payload.order), null, "the earlier order carries no mark");

  const { fakeSent } = await import("../src/services/phone-codes/provider.ts");
  const lastCode = (phone) => fakeSent.filter((one) => one.to === e164(phone)).at(-1);
  const older = (phone, minutes) =>
    prisma.$executeRaw`UPDATE phone_codes
        SET created_at = created_at - make_interval(mins => ${minutes}::int),
            expires_at = expires_at - make_interval(mins => ${minutes}::int)
      WHERE destination = ${e164(phone)}`;
  const ask = (who, channel = "whatsapp") =>
    who.post("/phone-codes", { phone: who.phone, channel });
  const type = (who, typed) =>
    who.post("/phone-codes/verify", { phone: who.phone, code: String(typed) });

  // ── the code ─────────────────────────────────────────────────────────────
  const sent = await ask(zainab);
  assert.deepEqual(sent.payload, { step: "code", minutes: 10, resendAfterSeconds: 45 });
  const message = lastCode(zainab.phone);
  assert.match(message.code, /^\d{6}$/);
  assert.equal(message.body, `متجر a: رمزك هو ${message.code}. صالح لمدة ١٠ دقائق. لا تعطه لأحد.`);
  const kept = await prisma.phoneCode.findFirst({ where: { destination: e164(zainab.phone) } });
  assert.ok(!JSON.stringify(kept).includes(message.code), "the table does not hold the code");
  const again = await ask(zainab);
  assert.equal(code(again), "CODE_TOO_SOON");
  assert.ok(again.payload.error.retryAfterSeconds <= 45);

  const bad = String((Number(message.code) + 1) % 1_000_000).padStart(6, "0");
  const wrong = await type(zainab, bad);
  assert.deepEqual([wrong.status, code(wrong)], [422, "CODE_WRONG"]);
  assert.equal(wrong.payload.error.attemptsLeft, 4);
  assert.equal((await type(zainab, "123")).status, 422, "five digits are not a code");
  assert.equal(code(await zainab.order()), "PHONE_CODE_REQUIRED", "a wrong try opens nothing");
  const elsewhere = { ...person(other, zainab.phone) };
  assert.equal(code(await type(elsewhere, message.code)), "CODE_EXPIRED", "one store's code");

  const arabic = message.code.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
  assert.equal((await type(zainab, arabic)).status, 200);
  assert.equal(code(await type(zainab, message.code)), "CODE_EXPIRED", "it is read once");

  const placed = await zainab.order();
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  assert.equal((await checkOf(placed.payload.order)).result, "confirmed");
  assert.ok(!JSON.stringify(placed.payload).includes("phoneCheck"), "the shopper is not told");

  // ── who is asked again ───────────────────────────────────────────────────
  assert.equal((await zainab.order()).status, 201, "the same device is not");
  assert.equal((await ask(zainab)).payload.step, "none");
  const herLaptop = person(store, zainab.phone);
  assert.equal(code(await herLaptop.order()), "PHONE_CODE_REQUIRED", "another device");
  assert.equal(code(await elsewhere.order()), "PHONE_CODE_REQUIRED", "another store");
  const sister = { ...person(store, number(2)), browser: zainab.browser };
  assert.equal(
    code(
      await zainab.post(
        "/checkout/landing",
        {
          ...{ fullName: "أختها", phone: sister.phone, variantId: store.product.variants[0].id },
          ...{ quantity: 1, governorate: "Baghdad", city: "بغداد", fullAddress: "حي الجامعة" },
        },
        { "idempotency-key": `${testId}-landing` }
      )
    ),
    "PHONE_CODE_REQUIRED",
    "another number on her device, at the landing form"
  );

  // ── five tries, ten minutes, and the message that came late ──────────────
  await older(zainab.phone, 1);
  await ask(herLaptop);
  const { code: right } = lastCode(zainab.phone);
  const not = String((Number(right) + 1) % 1_000_000).padStart(6, "0");
  for (const left of [4, 3, 2, 1])
    assert.equal((await type(herLaptop, not)).payload.error.attemptsLeft, left);
  assert.equal(code(await type(herLaptop, not)), "CODE_SPENT");
  assert.equal(code(await type(herLaptop, right)), "CODE_SPENT", "the right one comes too late");
  await older(zainab.phone, 1);
  assert.equal((await ask(herLaptop)).payload.step, "code");
  await older(zainab.phone, 11);
  assert.equal(code(await type(herLaptop, lastCode(zainab.phone).code)), "CODE_EXPIRED");
  await ask(herLaptop);
  const byWhatsapp = lastCode(zainab.phone).code;
  assert.equal((await ask(herLaptop, "sms")).payload.step, "code", "the other way at once");
  assert.equal((await type(herLaptop, byWhatsapp)).status, 200, "either message is taken");

  // ── five an hour to one number in one store, whoever asks ────────────────
  const flooded = person(store, number(3));
  const messagesTo = (phone) => fakeSent.filter((one) => one.to === e164(phone)).length;
  /** `send` pressed this many times, each a minute after the last. */
  const inARow = async (times, send, phone) => {
    const answers = [];
    for (let n = 0; n < times; n += 1) {
      answers.push(await send());
      await older(phone, 1);
    }
    return answers;
  };
  await forgetLimits();
  limitsKept = true;
  const asks = await inARow(6, () => ask(flooded), flooded.phone);
  assert.deepEqual(
    asks.map((one) => one.payload.step),
    ["code", "code", "code", "code", "code", "none"]
  );
  assert.equal(messagesTo(flooded.phone), 5, "and no sixth message");
  const spent = await flooded.order();
  assert.equal(spent.status, 201, JSON.stringify(spent.payload));
  assert.equal((await checkOf(spent.payload.order)).result, "unconfirmed", "selling goes on");

  // ── a stranger at the sign-in door does not spend the codes of his order ──
  limitsKept = false;
  const hala = person(store, number(3, "20"));
  await prisma.customer.create({
    data: {
      ...{ storeId: store.id, fullName: "هالة", isGuest: true },
      ...{ phone: hala.phone, phoneNormalized: e164(hala.phone) },
    },
  });
  await forgetLimits();
  limitsKept = true;
  const stranger = person(store, hala.phone, "203.0.113.9");
  const signIn = () =>
    stranger.post("/account/code", { by: "phone", phone: hala.phone, channel: "whatsapp" });
  const presses = await inARow(6, signIn, hala.phone);
  assert.deepEqual(
    presses.map((one) => one.status),
    [202, 202, 202, 202, 202, 429]
  );
  assert.equal(code(await hala.order()), "PHONE_CODE_REQUIRED");
  assert.equal((await ask(hala)).payload.step, "code", "her own codes are all there");
  assert.equal((await type(hala, lastCode(hala.phone).code)).status, 200);
  assert.equal((await hala.order()).status, 201);

  // ── numbers typed at random, from one address and from many ──────────────
  limitsKept = false;
  await forgetLimits();
  limitsKept = true;
  let typed = 0;
  /** Another number each time, and nobody reads its code back. */
  const unread = (from) => {
    typed += 1;
    return ask(person(store, `0779${stamp.slice(0, 5)}${String(typed).padStart(2, "0")}`, from));
  };
  const steps = [];
  for (let n = 0; n < 12; n += 1) steps.push((await unread("198.51.100.1")).payload.step);
  assert.deepEqual(steps, [...Array(10).fill("code"), "none", "none"], "ten from one address");
  const sentSoFar = fakeSent.length;
  const neighbour = person(store, number(3, "30"), "198.51.100.1");
  const bought1 = await neighbour.order();
  assert.equal(bought1.status, 201, "the same address still buys");
  assert.equal((await checkOf(bought1.payload.order)).result, "unconfirmed");
  for (let n = 0; n < 24; n += 1) await unread(`198.51.100.${10 + Math.floor(n / 6)}`);
  assert.equal(fakeSent.length, sentSoFar + 20, "thirty an hour from one store");
  assert.equal((await person(store, number(3, "40"), "192.0.2.7").order()).status, 201);

  // ── a code read back is not counted: a busy store is not stopped ─────────
  limitsKept = false;
  await forgetLimits();
  limitsKept = true;
  for (let n = 0; n < 14; n += 1) {
    const buyer = person(store, `0778${stamp.slice(0, 5)}${String(n).padStart(2, "0")}`);
    assert.equal((await ask(buyer)).payload.step, "code", `buyer ${n}`);
    assert.equal((await type(buyer, lastCode(buyer.phone).code)).status, 200);
  }
  limitsKept = false;
  const twice = await Promise.all([ask(person(store, number(4))), ask(person(store, number(4)))]);
  assert.deepEqual(twice.map((one) => one.status).sort(), [200, 429], "two presses, one message");

  // ── no message reaches him: the order passes, and says so ────────────────
  const noWhatsapp = person(store, number(5, "98"));
  assert.equal((await ask(noWhatsapp)).payload.step, "channel", "try the other way");
  assert.equal(code(await noWhatsapp.order()), "PHONE_CODE_REQUIRED");
  assert.equal((await ask(noWhatsapp, "sms")).payload.step, "code");
  const unreachable = person(store, number(6, "99"));
  await ask(unreachable);
  assert.equal((await ask(unreachable, "sms")).payload.step, "none");
  const passed = await unreachable.order();
  assert.equal(passed.status, 201, JSON.stringify(passed.payload));
  assert.equal((await checkOf(passed.payload.order)).result, "unconfirmed");

  // ── the store sees it on the list and on the order ───────────────────────
  const at = `/merchant/stores/${store.slug}/orders`;
  const page = async (order) =>
    (await request(`${at}/${order.id}`, { token: store.token })).payload.order;
  const row = async (order) =>
    (await merchantOrders(request, store)).find((one) => one.id === order.id).numberMark;
  assert.equal(await row(early.payload.order), null);
  assert.equal(await row(placed.payload.order), "confirmed");
  assert.equal(await row(passed.payload.order), "unconfirmed");
  assert.equal((await page(passed.payload.order)).numberMark, "unconfirmed");

  // ── «ليس لي» ─────────────────────────────────────────────────────────────
  const panel = async (order) =>
    (await request(`${at}/${order.id}/whatsapp`, { token: store.token })).payload;
  const linkIn = (body) => /\/number\?t=([\w.-]+)/.exec(body)?.[1];
  const bodies = (await panel(passed.payload.order)).templates.map((one) => one.body);
  const token = linkIn(bodies[0]);
  assert.ok(token, bodies[0]);
  assert.ok(bodies[0].includes(`${PUBLIC}/store/${store.slug}/number?t=`));
  const confirmedBodies = (await panel(placed.payload.order)).templates.map((one) => one.body);
  assert.ok(!confirmedBodies.some(linkIn), "a confirmed number is not asked");

  const owner = person(store, unreachable.phone);
  const view = () => owner.post("/number-orders/view", { token });
  const say = (answer, given = token) =>
    owner.post("/number-orders/answer", { token: given, answer });
  const seen = await view();
  assert.equal(seen.status, 200, JSON.stringify(seen.payload));
  assert.deepEqual(seen.payload.order, {
    ...{ phone: e164(unreachable.phone), state: "unconfirmed", cash: true },
    orderNumber: passed.payload.order.orderNumber,
    createdAt: seen.payload.order.createdAt,
  });
  const forged = token.replace(/^[^.]+/, early.payload.order.id);
  assert.equal((await say("not_mine", forged)).status, 404, "one order's link is its own");
  const inOther = await person(other, unreachable.phone).post("/number-orders/view", { token });
  assert.equal(inOther.status, 404, "and its own store's");
  assert.deepEqual((await say("mine")).payload, { state: "unconfirmed" }, "his word is no code");
  assert.deepEqual((await say("not_mine")).payload, { state: "disputed" });
  assert.equal(await row(passed.payload.order), "disputed");
  const silent = await panel(passed.payload.order);
  assert.deepEqual([silent.waReady, silent.reason], [false, "disputed"]);
  const press = await request(`${at}/${passed.payload.order.id}/whatsapp/sends`, {
    ...{ method: "POST", token: store.token, body: { templateKey: "orderCreated" } },
  });
  assert.equal(press.status, 422, "he is written to no more about it");

  // ── off his record, at this store and over the platform ──────────────────
  const { reliabilityOf } = await import("../src/services/orders/customer-reliability.ts");
  const his = (await page(passed.payload.order)).deliveryRecord;
  assert.equal(his?.orders ?? 0, 0, "this store's record");
  assert.equal((await reliabilityOf(e164(unreachable.phone))).orders, 0, "the platform's");

  // ── «لي» with the code confirms the order ────────────────────────────────
  const { id: orderId } = passed.payload.order;
  await prisma.customer.updateMany({
    where: { orders: { some: { id: orderId } } },
    data: { phone: number(7), phoneNormalized: e164(number(7)) },
  });
  const reached = { ...owner, phone: number(7) };
  await ask(reached);
  assert.equal((await type(reached, lastCode(reached.phone).code)).status, 200);
  assert.deepEqual((await say("mine")).payload, { state: "confirmed" });
  assert.deepEqual((await say("not_mine")).payload, { state: "confirmed" }, "and it stays so");
  assert.equal((await reliabilityOf(e164(number(7)))).orders, 1, "it counts again");

  // ── the signed-in shopper ────────────────────────────────────────────────
  const ali = person(store, number(8));
  const registered = await ali.post("/account/register", {
    ...{ phone: ali.phone, fullName: "علي", password: "Shopper!2026Pass" },
    email: `${testId}.ali@codiq.test`,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const cart = await ali.post("/cart/items", { productId: store.product.id, quantity: 1 });
  const buy = () =>
    ali.post(
      "/checkout",
      {
        ...{ cartVersion: cart.payload.cart.version, address: ali.address },
        paymentMethodCode: "cod",
      },
      { "idempotency-key": `${testId}-ali` }
    );
  assert.equal(code(await buy()), "PHONE_CODE_REQUIRED");
  await ask(ali);
  assert.equal((await type(ali, lastCode(ali.phone).code)).status, 200);
  const bought = await buy();
  assert.equal(bought.status, 201, JSON.stringify(bought.payload));
  await prisma.verifiedDevice.deleteMany({ where: { storeId: store.id } });
  assert.equal((await buy()).status, 200, "a placed order is read back without a code");

  // ── the market: once for all of it ───────────────────────────────────────
  const { assertShopperMayBuy } = await import("../src/modules/market-account/phone.ts");
  const { registerTestShopper } = await import("./helpers/market-shopper.mjs");
  const sara = cookieBrowser(base);
  const saraPhone = number(9);
  const made = await registerTestShopper(sara.request, prisma, saraPhone);
  await assert.rejects(assertShopperMayBuy(made.shopper.id), { code: "PHONE_CODE_REQUIRED" });
  const market = (path, body) =>
    sara.request(`/market/me/phone-code${path}`, { method: "POST", body });
  assert.equal((await market("", { channel: "whatsapp" })).payload.step, "code");
  assert.ok(lastCode(saraPhone).body.startsWith("كودك ماركت: رمزك هو "));
  assert.equal((await market("/verify", { code: lastCode(saraPhone).code })).status, 200);
  assert.equal(await assertShopperMayBuy(made.shopper.id), "confirmed");
  assert.equal((await market("", { channel: "sms" })).payload.step, "none", "not asked again");
  const noor = cookieBrowser(base);
  const noorPhone = number(9, "20");
  const hers = await registerTestShopper(noor.request, prisma, noorPhone);
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const askNoor = () =>
    noor.request("/market/me/phone-code", { method: "POST", body: { channel: "whatsapp" } });
  const marketAsks = await inARow(6, askNoor, noorPhone);
  assert.deepEqual(marketAsks.at(-1).payload.step, "none", JSON.stringify(marketAsks.at(-1)));
  assert.equal(await assertShopperMayBuy(hers.shopper.id), "unconfirmed", "and here as well");
  delete process.env.CODIQ_PHONE_CODES_PROVIDER;
  assert.equal(await assertShopperMayBuy(made.shopper.id), undefined, "and no mark with no sender");

  console.log("phone-codes integration passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
