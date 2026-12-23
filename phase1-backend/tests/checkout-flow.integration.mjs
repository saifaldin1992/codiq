/**
 * ق-464, ق-465 — ordering without surprises, by the server's own answers.
 *
 *   1. A price that moved after the cart was filled refuses the order and names the line with
 *      both prices; the cart is still his, at the new price, and the next press goes through.
 *   2. The total he pressed on is the total he is charged: a fee that moved is refused first.
 *   3. A new guest's refused order leaves him a guest with his cart — no half-made account.
 *   4. A returning guest is sent what is in his browser, never what an old visit left behind.
 *   5. His number's row says nothing about itself: no session, no email.
 *   6. The same key with other data names the order the first press placed.
 *   7. An order form is on the product page of a store opened now; the guest door closes it.
 *
 * Run: pnpm checkout:flow
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");

const runId = `flow-${Date.now()}`;
const digits = String(Date.now()).slice(-7);
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

try {
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const merchant = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: "متجر الطلب الهادئ",
    phone: `+9647${digits}01`,
    email: `${runId}@codiq.test`,
    password: "CheckoutFlow!2026",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: "متجر الطلب الهادئ",
      slug: runId,
      defaultSubdomain: runId,
    },
  });
  const slug = store.slug;
  const fee = (amountIqd) =>
    prisma.deliveryRate.upsert({
      where: { storeId_governorate: { storeId: store.id, governorate: "Baghdad" } },
      create: { storeId: store.id, governorate: "Baghdad", amountIqd, isEnabled: true },
      update: { amountIqd },
    });
  await fee(5000);
  const product = async (sku, name, priceIqd) => {
    const row = await prisma.product.create({
      data: { storeId: store.id, sku, name, priceIqd, stockQuantity: 50 },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: row.id } });
    return { id: row.id, variantId: variant.id };
  };
  const reprice = ({ id, variantId }, priceIqd) =>
    prisma.$transaction([
      prisma.product.update({ where: { id }, data: { priceIqd } }),
      prisma.productVariant.update({ where: { id: variantId }, data: { priceIqd } }),
    ]);
  const scarf = await product("FLOW-1", "وشاح", 20000);
  const candle = await product("FLOW-2", "شمعة", 7000);

  const cartOf = async (shopper) => (await shopper.request(`/store/${slug}/cart`)).payload.cart;
  const add = async (shopper, { id }, quantity = 1) => {
    const added = await shopper.request(`/store/${slug}/cart/items`, {
      method: "POST",
      body: { productId: id, quantity },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    return added.payload.cart;
  };
  const order = (shopper, phone, body, key = randomUUID()) =>
    shopper.request(`/store/${slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": key },
      body: {
        fullName: "زينب كاظم حسين",
        phone,
        address: {
          recipientName: "زينب كاظم حسين",
          phoneContact: phone,
          governorate: "Baghdad",
          city: "بغداد",
          fullAddress: "الكرادة، شارع ٦٢، دار ٩",
        },
        paymentMethodCode: "cod",
        ...body,
      },
    });
  const rowsOf = (phone) =>
    prisma.customer.count({
      where: { storeId: store.id, phoneNormalized: `+964${phone.slice(1)}` },
    });
  const session = `codiq_customer_session_${slug}`;

  // ── 1. the price moved ───────────────────────────────────────────────────
  const zainab = cookieBrowser(base);
  const herPhone = `0771${digits}`;
  const first = await add(zainab, scarf, 2);
  await reprice(scarf, 23000);
  const moved = await order(zainab, herPhone, { cartVersion: first.version });
  assert.equal(moved.status, 422, JSON.stringify(moved.payload));
  assert.equal(moved.payload.error.code, "CART_PRICE_CHANGED");
  assert.deepEqual(
    moved.payload.error.lines.map(({ productName, wasIqd, nowIqd }) => [
      productName,
      wasIqd,
      nowIqd,
    ]),
    [["وشاح", 20000, 23000]],
    "the refusal names the line, what it was and what it is"
  );
  const corrected = await cartOf(zainab);
  assert.deepEqual(
    corrected.items.map((item) => [item.quantity, item.priceSnapshotIqd]),
    [[2, 23000]],
    "her cart is still hers, at the price she now sees"
  );
  // ── 3. …and she is still a guest: nothing half-made stands behind her ────
  assert.equal(zainab.has(session), false, "no session came with a refusal");
  assert.equal(await rowsOf(herPhone), 0, "no customer row either");

  // ── 2. the total she pressed on ──────────────────────────────────────────
  await fee(6000);
  const total = 2 * 23000 + 6000;
  const staleFee = await order(zainab, herPhone, {
    cartVersion: corrected.version,
    expectedTotalIqd: 2 * 23000 + 5000,
  });
  assert.equal(staleFee.status, 409, JSON.stringify(staleFee.payload));
  assert.equal(staleFee.payload.error.code, "ORDER_TOTAL_CHANGED");
  assert.deepEqual(
    [staleFee.payload.error.totalIqd, staleFee.payload.error.deliveryFeeIqd],
    [total, 6000]
  );
  assert.equal(await prisma.storeOrder.count({ where: { storeId: store.id } }), 0);
  const key = randomUUID();
  const terms = { cartVersion: corrected.version, expectedTotalIqd: total };
  const placed = await order(zainab, herPhone, terms, key);
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  assert.equal(placed.payload.order.totalIqd, total);
  assert.equal(placed.payload.order.customerName, "زينب كاظم حسين", "the whole name");
  assert.equal(
    placed.payload.account.isGuest,
    true,
    "her first order opens her row, with a session"
  );
  assert.ok(zainab.has(session));

  // ── 6. the same key ──────────────────────────────────────────────────────
  // Her answer was lost, so she still holds the cart's cookie and no session.
  const withCart = (cookie) => ({
    request: (path, init) =>
      cookieBrowser(base).request(path, { ...init, headers: { ...init.headers, cookie } }),
  });
  const lost = cookieBrowser(base);
  const lostPhone = `0772${digits}`;
  const lostCart = await add(lost, candle);
  const token = `codiq_cart_${slug}=${lost.cookie(`codiq_cart_${slug}`)}`;
  const again = { cartVersion: lostCart.version, expectedTotalIqd: 13000 };
  const lostKey = randomUUID();
  const one = await order(lost, lostPhone, again, lostKey);
  assert.equal(one.status, 201, JSON.stringify(one.payload));
  const same = await order(withCart(token), lostPhone, again, lostKey);
  assert.equal(same.status, 200, JSON.stringify(same.payload));
  assert.equal(same.payload.order.id, one.payload.order.id, "sent again as it was: that order");
  const changed = await order(withCart(token), lostPhone, { ...again, note: "بعد العصر" }, lostKey);
  assert.equal(changed.status, 409, JSON.stringify(changed.payload));
  assert.equal(changed.payload.error.code, "IDEMPOTENCY_KEY_REUSED");
  assert.equal(changed.payload.error.placed.orderNumber, one.payload.order.orderNumber);
  const otherPhone = await order(withCart(token), `0773${digits}`, again, lostKey);
  assert.equal(otherPhone.payload.error.code, "CART_ALREADY_CHECKED_OUT");
  assert.equal(otherPhone.payload.error.placed?.orderNumber, one.payload.order.orderNumber);
  assert.equal(
    await prisma.storeOrder.count({ where: { storeId: store.id } }),
    2,
    "no third order"
  );

  // ── 4, 5. a returning guest ──────────────────────────────────────────────
  const row = await prisma.customer.findFirstOrThrow({
    where: { storeId: store.id, phoneNormalized: `+964${herPhone.slice(1)}` },
  });
  await prisma.customer.update({
    where: { id: row.id },
    data: { email: `${runId}.private@example.com` },
  });
  await add(zainab, scarf, 3); // signed in as her row: this stays in that cart
  const elsewhere = cookieBrowser(base);
  const small = await add(elsewhere, candle);
  const second = await order(elsewhere, herPhone, {
    cartVersion: small.version,
    expectedTotalIqd: 13000,
  });
  assert.equal(second.status, 201, JSON.stringify(second.payload));
  assert.deepEqual(
    second.payload.order.items.map((item) => [item.productName, item.quantity]),
    [["شمعة", 1]],
    "what this browser holds, and nothing the earlier visit left"
  );
  assert.deepEqual(
    (await cartOf(zainab)).items.map((item) => [item.productId, item.quantity]),
    [[scarf.id, 3]],
    "…which is still in the cart it was left in"
  );
  assert.equal(second.payload.account, null);
  assert.equal(elsewhere.has(session), false);
  assert.ok(!JSON.stringify(second.payload).includes("private@example.com"), "her email is hers");

  // A second window that changed the cart: he is told, not charged for what he did not see.
  const twoWindows = cookieBrowser(base);
  const seen = await add(twoWindows, candle);
  await add(twoWindows, scarf);
  const unseen = await order(twoWindows, `0774${digits}`, { cartVersion: seen.version });
  assert.equal(unseen.payload.error.code, "CART_VERSION_CONFLICT", JSON.stringify(unseen.payload));

  // ── 7. the order form ────────────────────────────────────────────────────
  assert.equal(store.productLandingMode, "all", "a store opened now has the form on");
  const [{ column_default: byDefault }] = await prisma.$queryRaw`
    SELECT column_default FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'product_landing_mode'`;
  assert.match(byDefault, /'all'/, "…whatever opens it");
  const hasForm = async ({ id }) =>
    (await cookieBrowser(base).request(`/store/${slug}/products/${id}`)).payload.product.landing;
  assert.equal(await hasForm(scarf), true);
  const book = await product("FLOW-3", "كتاب رقمي", 3000);
  await prisma.product.update({
    where: { id: book.id },
    data: { digitalKind: "content", digitalContent: "https://example.com/book" },
  });
  assert.equal(await hasForm(book), false, "a digital product is not asked where to go");
  const form = (shopper, body, formKey) =>
    shopper.request(`/store/${slug}/checkout/landing`, {
      method: "POST",
      headers: { "idempotency-key": formKey },
      body: {
        variantId: candle.variantId,
        quantity: 1,
        fullName: "حيدر جواد",
        phone: `0775${digits}`,
        governorate: "Baghdad",
        city: "بغداد",
        fullAddress: "المنصور، شارع ١٤ رمضان",
        ...body,
      },
    });
  const formKey = randomUUID();
  const haider = cookieBrowser(base);
  await add(haider, scarf);
  const oldTotal = await form(haider, { expectedTotalIqd: 12000 }, formKey);
  assert.equal(
    oldTotal.payload.error.code,
    "ORDER_TOTAL_CHANGED",
    JSON.stringify(oldTotal.payload)
  );
  assert.equal(oldTotal.payload.error.totalIqd, 13000);
  assert.equal(haider.has(session), false);
  assert.equal((await cartOf(haider)).items.length, 1, "his cart is where it was");
  const agreed = await form(haider, { expectedTotalIqd: 13000 }, formKey);
  assert.equal(agreed.status, 201, JSON.stringify(agreed.payload));
  const edited = await form(haider, { expectedTotalIqd: 20000, quantity: 2 }, formKey);
  assert.equal(edited.payload.error.placed?.orderNumber, agreed.payload.order.orderNumber);

  console.log(JSON.stringify({ suite: "checkout-flow", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
