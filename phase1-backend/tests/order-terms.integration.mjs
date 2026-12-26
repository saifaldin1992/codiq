/**
 * ق-526 — «شروط الطلب»: the least an order comes to, and the two boxes the merchant switches on.
 *
 *   1. He sets them; a bad amount, a stranger and another store's merchant are refused, and the
 *      store's public settings say only what is on.
 *   2. Under the minimum — counted after the coupon — an order is refused with what is left, by
 *      the store's checkout and the order form alike, and nothing is written; at it exactly it
 *      goes through.
 *   3. The second number is kept as numbers are, reaches the merchant's order, his papers, his
 *      files and the shopper's own order; a wrong one is refused, his first again is not kept.
 *   4. The market's cart and summary say what is left, and its checkout holds the same rule.
 *
 * Run: pnpm order-terms:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";
import { addHomeAddress, registerTestShopper } from "./helpers/market-shopper.mjs";

const testId = `term-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "order-terms-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "OrderTerms!2026",
  });
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  const { store: listed, product: sold } = await seedListedStore(prisma, {
    ...{ merchantId, testId, label: "m" },
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const lamp = await prisma.product.create({
    data: {
      ...{ storeId: store.id, sku: `${testId}-L`, name: "مصباح", priceIqd: 10000 },
      ...{ stockQuantity: 50, landingEnabled: true },
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: lamp.id } });
  await prisma.coupon.create({
    data: {
      ...{ storeId: store.id, code: "LESS", codeNormalized: "LESS" },
      ...{ kind: "fixed", amountOffIqd: 1000 },
    },
  });

  // ---------- 1. the merchant sets them ----------
  const url = (slug) => `/merchant/stores/${slug}/order-terms`;
  const set = (body, { slug = store.slug, token = store.token } = {}) =>
    request(url(slug), { method: "PUT", token, body });
  const shown = async () => {
    const { payload } = await request(`/store/${store.slug}/public-config`);
    return [payload.minOrderIqd, payload.asksSecondPhone, payload.asksNote];
  };
  const off = { minOrderIqd: null, askSecondPhone: false, askOrderNote: false };
  const on = { minOrderIqd: 30000, askSecondPhone: true, askOrderNote: true };
  assert.deepEqual((await request(url(store.slug), store)).payload, { terms: off });
  assert.deepEqual(await shown(), [undefined, undefined, undefined]);
  for (const minOrderIqd of [0, -5, 1.5, "30000"])
    assert.equal((await set({ ...on, minOrderIqd })).status, 422, `refused: ${minOrderIqd}`);
  assert.equal((await set(on, { token: "" })).status, 401);
  const stranger = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag: "b", phone: `+96478${String(Date.now()).slice(-8)}` },
    password: "OrderTerms!2026",
  });
  assert.equal((await set(on, { token: stranger.token })).status, 403);
  assert.deepEqual((await set(on)).payload, { terms: on });
  assert.deepEqual(await shown(), [30000, true, true]);

  // ---------- 2. under it, at it ----------
  const phone = `07714${digits}`;
  const where = { fullAddress: "الكرادة، شارع ٦٢", city: "بغداد", governorate: "Baghdad" };
  const order = async (key, quantity, extra = {}) => {
    const shopper = cookieBrowser(base);
    await clearLimits();
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { variantId: variant.id, quantity },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    return shopper.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: {
        cartVersion: added.payload.cart.version,
        ...{ fullName: "زينب علي", phone, paymentMethodCode: "cod" },
        address: { ...where, recipientName: "زينب علي", phoneContact: phone },
        ...extra,
      },
    });
  };
  const left = (answer) => {
    assert.equal(answer.status, 422, JSON.stringify(answer.payload));
    assert.equal(answer.payload.error.code, "ORDER_BELOW_MINIMUM");
    assert.match(answer.payload.error.message, /أقل مبلغ للطلب.*٣٠٬٠٠٠.*بقي/);
    return answer.payload.error.leftIqd;
  };
  assert.equal(left(await order("under", 2)), 10000);
  assert.equal(left(await order("coupon", 3, { couponCode: "LESS" })), 1000, "after the coupon");
  assert.equal(await prisma.storeOrder.count({ where: { storeId: store.id } }), 0);
  const placed = await order("at", 3, { secondPhone: "0780 123 4567", note: "اتصل قبل الوصول" });
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  assert.equal(placed.payload.order.totalIqd, 33000);

  await prisma.store.update({ where: { id: store.id }, data: { productLandingMode: "all" } });
  const form = async (key, quantity, extra = {}) => {
    await clearLimits();
    return cookieBrowser(base).request(`/store/${store.slug}/checkout/landing`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: { variantId: variant.id, quantity, fullName: "زينب علي", phone, ...where, ...extra },
    });
  };
  assert.equal(left(await form("form-under", 1)), 20000);
  const typed = { secondPhone: "07801234567" };
  const formed = await form("form-at", 3, typed);
  assert.equal(formed.status, 201, JSON.stringify(formed.payload));
  assert.equal((await form("form-at", 3, typed)).status, 200, "sent again, the same order");

  // ---------- 3. the second number ----------
  const second = "+9647801234567";
  const { id } = placed.payload.order;
  const rows = await prisma.storeOrder.findMany({ where: { storeId: store.id } });
  assert.deepEqual(
    rows.map((row) => row.secondPhone),
    [second, second]
  );
  const orderPage = await request(`/merchant/stores/${store.slug}/orders/${id}`, store);
  assert.equal(orderPage.payload.order.secondPhone, second);
  assert.equal(orderPage.payload.order.customerNote, "اتصل قبل الوصول");
  const csv = await fetch(`${base}/merchant/stores/${store.slug}/orders/export.csv`, {
    headers: { authorization: `Bearer ${store.token}` },
  });
  const [head, first] = (await csv.text()).split("\r\n");
  assert.ok(head.endsWith(",second_phone"), head);
  assert.ok(first.includes("9647801234567"), first);
  const wrong = await order("wrong", 3, { secondPhone: "12" });
  assert.deepEqual([wrong.status, wrong.payload.error.code], [422, "INVALID_SECOND_PHONE"]);
  const same = await order("same", 3, { secondPhone: phone });
  assert.equal(same.status, 201, JSON.stringify(same.payload));
  const kept = await prisma.storeOrder.findUniqueOrThrow({ where: { id: same.payload.order.id } });
  assert.equal(kept.secondPhone, null, "his first number again is no second one");

  // ---------- 4. the market ----------
  const market = cookieBrowser(base);
  const his = `07715${digits}`;
  await registerTestShopper(market.request, prisma, his);
  const home = await addHomeAddress(market.request, prisma, his);
  const soldVariant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: sold.id },
  });
  const minOrderIqd = soldVariant.priceIqd * 2;
  const terms = { minOrderIqd, askSecondPhone: true, askOrderNote: false };
  await prisma.store.update({ where: { id: listed.id }, data: terms });
  const added = await market.request("/market/cart/items", {
    method: "POST",
    body: { productId: sold.id, variantId: soldVariant.id, quantity: 1 },
  });
  assert.equal(added.status, 200, JSON.stringify(added.payload));
  const summary = async () =>
    (await market.request(`/market/checkout/${listed.slug}?addressId=${home.id}`)).payload;
  const quoted = await summary();
  assert.deepEqual(
    [quoted.ready, quoted.leftToMinimumIqd, quoted.store.minOrderIqd],
    [false, soldVariant.priceIqd, minOrderIqd]
  );
  assert.deepEqual([quoted.store.asksSecondPhone, quoted.store.asksNote], [true, undefined]);
  const inCart = (await market.request("/market/cart")).payload.stores[0];
  assert.deepEqual(
    [inCart.ready, inCart.leftToMinimumIqd, inCart.minOrderIqd],
    [true, soldVariant.priceIqd, minOrderIqd]
  );
  const buy = (key) =>
    market.request(`/market/checkout/${listed.slug}`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: { addressId: home.id, paymentMethodCode: "cod", secondPhone: "07801234567" },
    });
  const refused = await buy("market-under");
  assert.deepEqual([refused.status, refused.payload.error.code], [422, "ORDER_BELOW_MINIMUM"]);
  const line = inCart.lines[0].id;
  await market.request(`/market/cart/items/${line}`, { method: "PATCH", body: { quantity: 2 } });
  const enough = await summary();
  assert.deepEqual([enough.ready, enough.leftToMinimumIqd], [true, 0]);
  const bought = await buy("market-at");
  assert.equal(bought.status, 201, JSON.stringify(bought.payload));
  const sent = await prisma.storeOrder.findFirstOrThrow({ where: { storeId: listed.id } });
  assert.equal(sent.secondPhone, second);

  console.log(JSON.stringify({ suite: "order-terms", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
