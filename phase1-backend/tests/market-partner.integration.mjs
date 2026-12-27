/**
 * Marketplace M13b — the partner app, over HTTP. The test plays the partner:
 * it signs what the partner would sign.
 *
 *   A2  a signed handoff signs the shopper in and links the partner account
 *       (created if new, his name taken); forged, stale or replayed handoffs
 *       are refused; a handoff whose phone changed asks him to sign in again.
 *   F10 a linked shopper's payment link pays once, for exactly the cart it was
 *       made for: another account, another amount, a changed cart, a product
 *       gone out of stock, an expired link — refused, and the partner told to
 *       return the money. A shopper cannot claim «paid by the partner» himself.
 *       Cancelling a partner-paid order asks the partner to refund.
 *   ق-412 a report cut off half way — the server killed right after the order was written —
 *       ends in that one order, by the partner's repeat or by the worker, and its money is
 *       never sent back.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { pictureIn } from "./helpers/market-fields.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
delete process.env.CODIQ_PARTNER_APP_SECRET;
const SECRET = "test-only-partner-shared-secret-of-48-characters!";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { registerTestShopper } = await import("./helpers/market-shopper.mjs");
const { transitionOrderStatus } = await import("../src/services/order-lifecycle.service.ts");
const { domainEvents } = await import("../src/events/domain-events.ts");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [{ scope: { startsWith: "market_register" } }, { scope: { startsWith: "market_partner" } }],
  },
});

const testId = `m13p${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

function client(origin = base) {
  const jar = new Map();
  return async (path, { method = "GET", body, headers = {}, raw } = {}) => {
    const response = await fetch(`${origin}${path}`, {
      method,
      headers: {
        ...(body || raw ? { "content-type": "application/json" } : {}),
        origin,
        ...(jar.size ? { cookie: [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        ...headers,
      },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
    return { status: response.status, payload: await response.json().catch(() => null) };
  };
}
// What the partner app signs.
const handoff = (fields, secret = SECRET) => {
  const body = Buffer.from(
    JSON.stringify({
      v: 1,
      iat: Math.floor(Date.now() / 1000),
      nonce: randomBytes(16).toString("hex"),
      ...fields,
    })
  ).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
};
const report = (fields, secret = SECRET, origin = base) => {
  const raw = JSON.stringify(fields);
  return client(origin)("/partner/payment-links/complete", {
    method: "POST",
    raw,
    headers: { "x-codiq-signature": createHmac("sha256", secret).update(raw).digest("hex") },
  });
};
const refunded = (fields, secret = SECRET) => {
  const raw = JSON.stringify(fields);
  return client(base)("/partner/refunds/complete", {
    method: "POST",
    raw,
    headers: { "x-codiq-signature": createHmac("sha256", secret).update(raw).digest("hex") },
  });
};
const tokenOf = (deepLink) =>
  new URL(deepLink.replace("codiq-partner://", "https://partner.example/")).searchParams.get(
    "token"
  );

/** A second server on the same database, to be killed. */
async function serverToKill() {
  const script = `
    const { createApp } = await import("./phase1-backend/src/http/app.ts");
    const server = createApp().listen(0, () => console.log("PORT=" + server.address().port));
  `;
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "--eval", script],
    { env: process.env, stdio: ["ignore", "pipe", "inherit"] }
  );
  const port = await new Promise((resolve, reject) => {
    let out = "";
    child.once("exit", (code) => reject(new Error(`the second server exited: ${code}`)));
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const found = /PORT=(\d+)/.exec(out);
      if (found) resolve(found[1]);
    });
  });
  return { child, origin: `http://127.0.0.1:${port}` };
}

async function until(what, check) {
  for (let waited = 0; waited < 20_000; waited += 50) {
    const found = await check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`waited too long for ${what}`);
}

const summary = {};
const storeIds = [];
const aged = (minutes) => new Date(Date.now() - minutes * 60_000);

async function cutOffReports({ add, makeLink, livePartnerOrders, shopperId }) {
  const { partnerLinksSweep } = await import("../src/modules/market-partner/partner/complete.ts");
  const account = `acct-${testId}`;
  const tokenRow = (id) => prisma.checkoutToken.findUniqueOrThrow({ where: { id } });
  const ordersOf = async (link) =>
    prisma.storeOrder.findMany({
      where: {
        storeId: storeIds[0],
        paymentMethodCode: "market_partner",
        createdAt: { gte: (await tokenRow(link.linkId)).createdAt },
      },
      include: { marketPayment: true },
    });
  const fieldsOf = (link, paymentRef) => ({
    token: tokenOf(link.deepLink),
    partnerAccountId: account,
    amountIqd: link.amountIqd,
    paymentRef,
  });
  const inCart = () =>
    prisma.marketCartItem.count({ where: { cart: { shopperId }, storeId: storeIds[0] } });
  const second = await serverToKill();

  /**
   * The server is killed at the moment that matters: the order is written and its payment is not.
   * A lock that lets everyone read `market_payments` and no one write holds it exactly there.
   */
  const killAfterOrder = async (link, paymentRef, { child, origin }) => {
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe("LOCK TABLE market_payments IN EXCLUSIVE MODE");
        const answer = report(fieldsOf(link, paymentRef), SECRET, origin).then(
          () => "answered",
          () => "cut"
        );
        await until("the order", async () => (await ordersOf(link)).length);
        const gone = new Promise((resolve) => child.once("exit", resolve));
        child.kill("SIGKILL");
        await gone;
        assert.equal(await answer, "cut", "the partner got no answer");
      },
      { timeout: 60_000 }
    );
    const [placed, ...more] = await ordersOf(link);
    assert.deepEqual(
      [more.length, placed.marketPayment, (await tokenRow(link.linkId)).status],
      [0, null, "using"],
      "an order, and nothing yet that says it was paid"
    );
    return placed;
  };

  // 1. The partner asks again: not known yet, then the same order — never «give it back».
  await add(1);
  const first = (await makeLink()).payload;
  const placed = await killAfterOrder(first, `${testId}-cut-1`, second);
  const early = (await report(fieldsOf(first, `${testId}-cut-1`))).payload;
  assert.deepEqual([early.ok, early.refund, early.retryLater], [false, false, true]);
  const other = (await report(fieldsOf(first, `${testId}-cut-other`))).payload;
  assert.deepEqual([other.ok, other.refund, other.retryLater], [false, false, true]);
  const refused = await makeLink();
  assert.deepEqual(
    [refused.status, refused.payload.error.code],
    [409, "PAYMENT_LINK_IN_PROGRESS"],
    "the same cart is not paid for twice while its payment is being finished"
  );
  await prisma.checkoutToken.update({
    where: { id: first.linkId },
    // The link's own time is over too: an order that stands is finished all the same.
    data: { claimedAt: aged(3), expiresAt: aged(1) },
  });
  const repeats = await Promise.all(
    [1, 2].map(() => report(fieldsOf(first, `${testId}-cut-1`)).then((r) => r.payload))
  );
  assert.ok(
    repeats.some((answer) => answer.ok) && repeats.every((answer) => answer.refund !== true),
    JSON.stringify(repeats)
  );
  const [finished, ...extra] = await ordersOf(first);
  assert.deepEqual(
    [
      extra.length,
      finished.id,
      finished.status,
      finished.marketPayment.status,
      finished.marketPayment.providerRef,
      (await tokenRow(first.linkId)).orderId,
      await inCart(),
      await prisma.orderHandoverCode.count({ where: { orderId: placed.id } }),
    ],
    [0, placed.id, "new", "paid", `${testId}-cut-1`, placed.id, 0, 1],
    "one order, paid once, out of the cart, with its receipt code"
  );
  const late = (await report(fieldsOf(first, `${testId}-cut-other`))).payload;
  assert.deepEqual(
    [late.refund, late.reason, late.orderId],
    [true, "LINK_USED", placed.id],
    "the other payment goes back once the first has its order"
  );

  // 2. The partner never asks again: the worker finishes it.
  await add(1);
  const quiet = (await makeLink()).payload;
  const quietOrder = await killAfterOrder(quiet, `${testId}-cut-2`, await serverToKill());
  await partnerLinksSweep();
  assert.equal((await tokenRow(quiet.linkId)).status, "using", "too soon for the worker");
  await prisma.checkoutToken.update({
    where: { id: quiet.linkId },
    data: { claimedAt: aged(11) },
  });
  await Promise.all([partnerLinksSweep(), partnerLinksSweep()]);
  const [swept, ...sweptExtra] = await ordersOf(quiet);
  assert.deepEqual(
    [sweptExtra.length, swept.id, swept.status, swept.marketPayment.status, await inCart()],
    [0, quietOrder.id, "new", "paid", 0]
  );

  // 3. Cut off before the order: the repeat places it, once.
  const cutBefore = async (link, paymentRef, claimedAt) =>
    prisma.checkoutToken.update({
      where: { id: link.linkId },
      data: { status: "using", claimedAt, paymentRef },
    });
  await add(1);
  const before = (await makeLink()).payload;
  await cutBefore(before, `${testId}-cut-3`, aged(3));
  assert.equal((await report(fieldsOf(before, `${testId}-cut-3`))).payload.ok, true);
  assert.equal((await ordersOf(before)).length, 1);

  // 4. …and never repeated: nothing was placed, so once the link's time is over it is closed, and
  // the money goes back.
  await add(1);
  const lost = (await makeLink()).payload;
  await cutBefore(lost, `${testId}-cut-4`, aged(11));
  await prisma.checkoutToken.update({
    where: { id: lost.linkId },
    data: { expiresAt: aged(1) },
  });
  const live = await livePartnerOrders();
  await partnerLinksSweep();
  assert.deepEqual(
    [(await tokenRow(lost.linkId)).refusal, await livePartnerOrders()],
    ["INTERRUPTED", live]
  );
  assert.equal((await report(fieldsOf(lost, `${testId}-cut-4`))).payload.refund, true);

  // 5. The store cancelled the order before the payment was finished: the money goes back.
  const { placeMarketOrder } = await import("../src/modules/market-cart/checkout.service.ts");
  const gone = (await makeLink()).payload;
  await cutBefore(gone, `${testId}-cut-5`, aged(3));
  const row = await tokenRow(gone.linkId);
  const buyer = await prisma.shopper.findUniqueOrThrow({ where: { id: shopperId } });
  const store = await prisma.store.findUniqueOrThrow({ where: { id: storeIds[0] } });
  const { order } = await placeMarketOrder(
    buyer,
    store.slug,
    {
      addressId: row.addressId,
      fulfilment: "delivery",
      paymentMethodCode: "market_partner",
    },
    `partner-link-${row.id}`,
    { paidByPartner: true }
  );
  await transitionOrderStatus(store.id, { kind: "merchant", id: store.merchantId }, order.id, {
    toStatus: "cancelled",
    expectedVersion: order.version,
  });
  const cancelled = (await report(fieldsOf(gone, `${testId}-cut-5`))).payload;
  assert.deepEqual([cancelled.refund, cancelled.reason], [true, "ORDER_CANCELLED"]);
  assert.equal(await prisma.marketPayment.count({ where: { orderId: order.id } }), 0);
}

try {
  const merchant = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر",
    phone: `+96475${digits}8`.slice(0, 14),
    email: `${testId}@codiq.test`,
    password: "MarketPartner!2026",
  });
  const merchantId = merchant.payload.account.id;
  const store = await prisma.store.create({
    data: {
      merchantId,
      name: `بقالة ${testId}`,
      slug: `${testId}-a`,
      defaultSubdomain: `${testId}-a`,
      marketStatus: "listed",
      marketStatusAt: new Date(),
      marketListedAt: new Date(),
    },
  });
  storeIds.push(store.id);
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const rice = await prisma.product.create({
    data: {
      storeId: store.id,
      images: pictureIn(store.id),
      sku: `${testId}-rice`,
      name: "رز",
      priceIqd: 12_000,
      stockQuantity: 20,
    },
  });
  const phone = `+96477${digits}1`.slice(0, 14);

  // ── A2 ───────────────────────────────────────────────────────────────────
  assert.equal(
    (
      await client()("/market/partner/enter", {
        method: "POST",
        body: { token: handoff({ partnerAccountId: "acct-1", phone }) },
      })
    ).payload.error.code,
    "PARTNER_OFF",
    "off until configured"
  );
  process.env.CODIQ_PARTNER_APP_SECRET = SECRET;
  const enter = (api, token) => api("/market/partner/enter", { method: "POST", body: { token } });
  assert.equal(
    (
      await enter(
        client(),
        handoff(
          { partnerAccountId: "acct-1", phone },
          "a-forged-secret-of-the-same-length-48-characters"
        )
      )
    ).payload.error.code,
    "PARTNER_TOKEN_INVALID"
  );
  assert.equal(
    (
      await enter(
        client(),
        handoff({ partnerAccountId: "acct-1", phone, iat: Math.floor(Date.now() / 1000) - 600 })
      )
    ).payload.error.code,
    "PARTNER_TOKEN_EXPIRED"
  );
  const shopper = client();
  const first = handoff({ partnerAccountId: `acct-${testId}`, phone, name: "زينب" });
  const entered = await enter(shopper, first);
  assert.equal(entered.status, 200, JSON.stringify(entered.payload));
  assert.deepEqual(
    [entered.payload.linkedNow, entered.payload.shopper.fullName],
    [true, "زينب"],
    "linked, his name taken from the partner"
  );
  assert.equal(
    (await enter(client(), first)).payload.error.code,
    "PARTNER_TOKEN_USED",
    "a handoff works once"
  );
  const again = await enter(client(), handoff({ partnerAccountId: `acct-${testId}`, phone }));
  assert.equal(again.payload.linkedNow, false, "the link signs him in");
  assert.equal(
    (
      await enter(
        client(),
        handoff({ partnerAccountId: `acct-${testId}`, phone: `+96478${digits}2`.slice(0, 14) })
      )
    ).payload.error.code,
    "PARTNER_PHONE_MISMATCH",
    "a changed phone signs in again"
  );
  // Owner's decision 2026-12-07: a market account made with a password was made by whoever typed
  // the number. The partner does not attach to it — neither person gets the other's account.
  const typedPhone = `+96476${digits}8`.slice(0, 14);
  const typed = await registerTestShopper(client(), prisma, typedPhone);
  const onto = await enter(
    client(),
    handoff({ partnerAccountId: `acct-${testId}-t`, phone: typedPhone })
  );
  assert.equal(onto.status, 409);
  assert.equal(onto.payload.error.code, "PARTNER_PHONE_HAS_PASSWORD_ACCOUNT");
  assert.equal(
    await prisma.shopperPartnerLink.count({ where: { shopperId: typed.shopper.id } }),
    0,
    "nothing linked"
  );
  await prisma.shopper.delete({ where: { id: typed.shopper.id } });
  const me = (await shopper("/market/me/partner")).payload.partner;
  assert.equal(me.linked, true);
  assert.ok(new Date(me.lastSyncedAt) >= new Date(me.linkedAt), "«آخر مزامنة»");
  summary.signIn = true;

  // ── F10 ──────────────────────────────────────────────────────────────────
  const karrada = await prisma.district.findFirstOrThrow({
    where: { governorateKey: "Baghdad", nameAr: "الكرادة" },
  });
  const address = (
    await shopper("/market/me/addresses", {
      method: "POST",
      body: {
        label: "البيت",
        recipientName: "زينب",
        phone,
        altPhone: null,
        governorateKey: "Baghdad",
        districtId: karrada.id,
        addressLine: "شارع ٥٢",
        latitude: null,
        longitude: null,
      },
    })
  ).payload.address;
  assert.ok(address, "address");
  const add = (quantity) =>
    shopper("/market/cart/items", { method: "POST", body: { productId: rice.id, quantity } });
  await add(2);
  const makeLink = () =>
    shopper(`/market/checkout/${store.slug}/partner-link`, {
      method: "POST",
      body: { addressId: address.id },
    });
  const account = `acct-${testId}`;

  let link = (await makeLink()).payload;
  assert.equal(link.amountIqd, 27_000, "2 × 12,000 + 3,000 delivery");
  assert.match(link.deepLink, /^codiq-partner:\/\/pay\?token=/);
  assert.equal(
    (
      await report(
        {
          token: tokenOf(link.deepLink),
          partnerAccountId: account,
          amountIqd: 27_000,
          paymentRef: `${testId}-p-0`,
        },
        "a-forged-secret-of-the-same-length-48-characters"
      )
    ).status,
    401,
    "a forged report"
  );
  assert.equal(
    (
      await report({
        token: tokenOf(link.deepLink),
        partnerAccountId: "someone-else",
        amountIqd: 27_000,
        paymentRef: `${testId}-p-1`,
      })
    ).payload.reason,
    "ACCOUNT_MISMATCH",
    "another account's link"
  );
  link = (await makeLink()).payload;
  assert.equal(
    (
      await report({
        token: tokenOf(link.deepLink),
        partnerAccountId: account,
        amountIqd: 1,
        paymentRef: `${testId}-p-2`,
      })
    ).payload.reason,
    "AMOUNT_MISMATCH"
  );
  link = (await makeLink()).payload;
  await add(1);
  assert.equal(
    (
      await report({
        token: tokenOf(link.deepLink),
        partnerAccountId: account,
        amountIqd: 27_000,
        paymentRef: `${testId}-p-3`,
      })
    ).payload.reason,
    "CART_CHANGED",
    "the cart is not what the link was made for"
  );
  link = (await makeLink()).payload;
  assert.equal(link.amountIqd, 39_000);
  await prisma.product.update({ where: { id: rice.id }, data: { stockQuantity: 1 } });
  await prisma.productVariant.updateMany({
    where: { productId: rice.id },
    data: { stockQuantity: 1 },
  });
  const short = await report({
    token: tokenOf(link.deepLink),
    partnerAccountId: account,
    amountIqd: 39_000,
    paymentRef: `${testId}-p-4`,
  });
  assert.equal(short.payload.refund, true, "out of stock: the partner returns the money");
  await prisma.product.update({ where: { id: rice.id }, data: { stockQuantity: 20 } });
  await prisma.productVariant.updateMany({
    where: { productId: rice.id },
    data: { stockQuantity: 20 },
  });
  link = (await makeLink()).payload;
  await prisma.checkoutToken.update({
    where: { id: link.linkId },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal(
    (
      await report({
        token: tokenOf(link.deepLink),
        partnerAccountId: account,
        amountIqd: 39_000,
        paymentRef: `${testId}-p-5`,
      })
    ).payload.reason,
    "LINK_EXPIRED"
  );

  link = (await makeLink()).payload;
  const paid = await report({
    token: tokenOf(link.deepLink),
    partnerAccountId: account,
    amountIqd: 39_000,
    paymentRef: `${testId}-p-6`,
  });
  assert.equal(paid.status, 200, JSON.stringify(paid.payload));
  const order = await prisma.storeOrder.findUniqueOrThrow({ where: { id: paid.payload.orderId } });
  assert.deepEqual(
    [order.paymentMethodCode, order.paymentStatus, order.totalIqd],
    ["market_partner", "paid", 39_000]
  );
  const replay = await report({
    token: tokenOf(link.deepLink),
    partnerAccountId: account,
    amountIqd: 39_000,
    paymentRef: `${testId}-p-6`,
  });
  // Review batch 2, ح-٢: the SAME report again (its first answer was lost) is told the order is
  // paid — «refund» here would return money for an order that stands.
  assert.deepEqual(
    [replay.payload.ok, replay.payload.refund ?? false, replay.payload.orderId],
    [true, false, order.id],
    "the same report twice: paid, once"
  );
  const second = await report({
    token: tokenOf(link.deepLink),
    partnerAccountId: account,
    amountIqd: 39_000,
    paymentRef: `${testId}-p-7`,
  });
  assert.deepEqual(
    [second.payload.refund, second.payload.reason, second.payload.orderId],
    [true, "LINK_USED", order.id],
    "a link pays once: a second payment for it goes back"
  );
  // Two reports at once for one link: one pays, the other is told to retry — never «paid» twice, never «used» without an order.
  await add(1);
  const twin = (await makeLink()).payload;
  const both = await Promise.all(
    [1, 2].map((n) =>
      report({
        token: tokenOf(twin.deepLink),
        partnerAccountId: account,
        amountIqd: twin.amountIqd,
        paymentRef: `${testId}-p-twin-${n}`,
      })
    )
  );
  assert.equal(
    both.filter((r) => r.payload.ok).length,
    1,
    JSON.stringify(both.map((r) => r.payload))
  );
  assert.ok(
    both.every(
      (r) =>
        r.payload.ok ||
        r.payload.reason === "LINK_IN_PROGRESS" ||
        (r.payload.reason === "LINK_USED" && r.payload.orderId)
    ),
    "the other one is told the truth"
  );
  assert.deepEqual(
    [
      (await shopper(`/market/partner-links/${link.linkId}`)).payload.link.status,
      (await shopper(`/market/partner-links/${link.linkId}`)).payload.link.orderId,
    ],
    ["used", order.id],
    "the checkout page sees it paid"
  );
  assert.equal(
    await prisma.marketCartItem.count({
      where: { cart: { shopperId: entered.payload.shopper.id }, storeId: store.id },
    }),
    0,
    "bought: out of the cart"
  );
  summary.paymentLink = true;

  // ق-412: the same payment reported for a second link. It stays with the order it paid — sending
  // it back would leave that order unpaid — and no second order stands on it.
  const livePartnerOrders = () =>
    prisma.storeOrder.count({
      where: {
        storeId: store.id,
        paymentMethodCode: "market_partner",
        status: { not: "cancelled" },
      },
    });
  const liveBefore = await livePartnerOrders();
  await add(1);
  const clash = (await makeLink()).payload;
  const clashed = await report({
    token: tokenOf(clash.deepLink),
    partnerAccountId: account,
    amountIqd: clash.amountIqd,
    paymentRef: `${testId}-p-6`,
  });
  assert.deepEqual(
    [clashed.payload.ok, clashed.payload.refund, clashed.payload.reason, clashed.payload.orderId],
    [false, false, "PAYMENT_ALREADY_USED", order.id]
  );
  assert.equal(await livePartnerOrders(), liveBefore, "one payment, one order");
  await prisma.marketCartItem.deleteMany({
    where: { cart: { shopperId: entered.payload.shopper.id }, storeId: store.id },
  });
  summary.onePaymentOneOrder = true;

  await cutOffReports({ add, makeLink, livePartnerOrders, shopperId: entered.payload.shopper.id });
  summary.cutOff = true;

  // a shopper cannot say «the partner paid»
  await add(1);
  assert.equal(
    (
      await shopper(`/market/checkout/${store.slug}`, {
        method: "POST",
        body: { addressId: address.id, paymentMethodCode: "market_partner" },
        headers: { "idempotency-key": `${testId}-self-claim-idempotency` },
      })
    ).payload.error.code,
    "PAYMENT_METHOD_NOT_SUPPORTED"
  );
  // an unlinked shopper gets no link
  const plain = client();
  await registerTestShopper(plain, prisma, `+96479${digits}3`.slice(0, 14));
  assert.equal(
    (
      await plain(`/market/checkout/${store.slug}/partner-link`, {
        method: "POST",
        body: { addressId: address.id },
      })
    ).payload.error.code,
    "PARTNER_NOT_LINKED"
  );
  summary.refusals = true;

  // ق-514: cancelling a partner-paid order asks the partner to give the money back; it is said to
  // be back once the partner signs that it is.
  await transitionOrderStatus(store.id, { kind: "merchant", id: merchantId }, order.id, {
    toStatus: "cancelled",
    expectedVersion: order.version,
  });
  await domainEvents.drain();
  const payment = await prisma.marketPayment.findUniqueOrThrow({
    where: { orderId: order.id },
    include: { events: true },
  });
  assert.deepEqual(
    [
      payment.method,
      payment.status,
      payment.refundedIqd,
      payment.events.some((event) => event.kind === "refund_requested"),
    ],
    ["partner", "refunding", 0, true]
  );
  const paymentStatus = async () =>
    (await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } })).paymentStatus;
  assert.notEqual(await paymentStatus(), "refunded", "not back yet");
  const word = { paymentRef: payment.providerRef, amountIqd: 39_000 };
  assert.equal((await refunded(word, "another secret")).status, 401);
  assert.equal((await refunded({ ...word, amountIqd: 1 })).status, 422);
  assert.equal((await refunded({ ...word, paymentRef: `${testId}-none` })).status, 404);
  assert.notEqual(await paymentStatus(), "refunded", "a word refused changes nothing");
  const [one, two] = await Promise.all([refunded(word), refunded(word)]);
  assert.deepEqual([one.status, two.status], [200, 200], JSON.stringify([one, two]));
  assert.equal((await refunded(word)).payload.duplicate, true);
  const back = await prisma.marketPayment.findUniqueOrThrow({
    where: { id: payment.id },
    include: { events: { where: { kind: "refunded" } } },
  });
  assert.deepEqual(
    [back.status, back.refundedIqd, back.events.length, await paymentStatus()],
    ["refunded", 39_000, 1, "refunded"]
  );
  summary.refund = true;

  // unlinking ends the link and its open payment links
  const open = (await makeLink()).payload;
  assert.equal(
    (await shopper("/market/me/partner", { method: "DELETE" })).payload.partner.linked,
    false
  );
  assert.equal(
    (await prisma.checkoutToken.findUniqueOrThrow({ where: { id: open.linkId } })).status,
    "replaced"
  );
  summary.unlink = true;

  console.log(JSON.stringify({ suite: "market-partner", ok: true, summary }, null, 2));
} finally {
  delete process.env.CODIQ_PARTNER_APP_SECRET;
  await prisma.store
    .updateMany({
      where: { id: { in: storeIds } },
      data: { marketStatus: "unlisted", marketStatusAt: new Date() },
    })
    .catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
