/**
 * Ideas study ك-5 — «توصيل مجاني» on a product is a promise the checkout keeps. Under the owner's
 * decision (ق-298) the fee falls only when EVERY product in the cart carries the tag; one ordinary
 * product beside it and the whole fee is paid.
 *
 *   1. The storefront cart says which lines ship free; the product page says it too.
 *   2. A cart of free-delivery products alone: the order's fee is 0.
 *   3. One ordinary product beside it: the full fee.
 *   4. A free-shipping coupon on a cart that already ships free waives nothing — the redemption
 *      does not book a saving the coupon did not make.
 *   5. The market's summary for the same store says the same, before the shopper pays.
 *
 *   6. ق-524 — «توصيل مجاني فوق مبلغ»: the merchant sets it, the storefront and the market say it,
 *      and an order whose goods reach it AFTER the store's discounts pays no fee, whatever its
 *      products; under it the fee is back. Either rule is enough.
 *   7. A bundle's saving is in the market's summary, so what it quotes is what the order charges.
 *
 * Run: pnpm free-delivery:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";
import { addHomeAddress, registerTestShopper } from "./helpers/market-shopper.mjs";

const testId = `frdl-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "free-delivery-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "FreeDelivery!2026",
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const variantOf = async (storeId, sku, tags) => {
    const product = await prisma.product.create({
      data: { storeId, sku, name: `منتج ${sku}`, priceIqd: 10000, stockQuantity: 20, tags },
    });
    return prisma.productVariant.findFirstOrThrow({ where: { productId: product.id } });
  };
  const free = await variantOf(store.id, `${testId}-F`, ["free_delivery", "original"]);
  const plain = await variantOf(store.id, `${testId}-P`, ["original"]);
  await prisma.coupon.create({
    data: {
      storeId: store.id,
      code: "SHIP",
      codeNormalized: "SHIP",
      kind: "free_shipping",
    },
  });

  // ---------- 1. the product page and the cart say it ----------
  const detail = await request(`/store/${store.slug}/products/${free.productId}`);
  assert.equal(detail.status, 200, JSON.stringify(detail.payload));
  assert.equal(detail.payload.product.freeDelivery, true);
  const plainDetail = await request(`/store/${store.slug}/products/${plain.productId}`);
  assert.equal(plainDetail.payload.product.freeDelivery, false);

  const buy = async (variants, key, couponCode, quantity = 1) => {
    const shopper = cookieBrowser(base);
    let cart;
    for (const variantId of variants) {
      await clearLimits();
      const added = await shopper.request(`/store/${store.slug}/cart/items`, {
        method: "POST",
        body: { variantId, quantity },
      });
      assert.equal(added.status, 200, JSON.stringify(added.payload));
      cart = added.payload.cart;
    }
    await clearLimits();
    const placed = await shopper.request(`/store/${store.slug}/checkout/guest`, {
      method: "POST",
      headers: { "idempotency-key": `${testId}-${key}` },
      body: {
        cartVersion: cart.version,
        fullName: "زبون التوصيل",
        phone: `07714${digits}`,
        address: {
          recipientName: "زبون التوصيل",
          fullAddress: "الكرادة، شارع ٦٢",
          city: "بغداد",
          governorate: "Baghdad",
          phoneContact: `07714${digits}`,
        },
        paymentMethodCode: "cod",
        ...(couponCode ? { couponCode } : {}),
      },
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return { cart, order: placed.payload.order };
  };

  // ---------- 2. free-delivery products alone ship free ----------
  const alone = await buy([free.id], "alone");
  assert.deepEqual(
    alone.cart.items.map((item) => item.product.freeDelivery),
    [true],
    "the cart line says it ships free"
  );
  assert.equal(alone.order.deliveryFeeIqd, 0);
  assert.equal(alone.order.totalIqd, 10000);

  // ---------- 3. one ordinary product beside it: the whole fee (ق-298) ----------
  const mixed = await buy([free.id, plain.id], "mixed");
  assert.deepEqual(
    mixed.cart.items.map((item) => item.product.freeDelivery),
    [true, false]
  );
  assert.equal(mixed.order.deliveryFeeIqd, 3000);
  assert.equal(mixed.order.totalIqd, 23000);

  // ---------- 4. a free-shipping coupon waives nothing that was already free ----------
  const coupon = await buy([free.id], "coupon", "SHIP");
  assert.equal(coupon.order.deliveryFeeIqd, 0);
  const redemption = await prisma.couponRedemption.findFirstOrThrow({
    where: { orderId: coupon.order.id },
  });
  assert.equal(redemption.waivedDeliveryFeeIqd, 0, "the coupon saved nothing here");

  // ---------- 5. the market's summary says it before he pays ----------
  const { store: listed, product } = await seedListedStore(prisma, {
    merchantId: (await prisma.store.findUniqueOrThrow({ where: { id: store.id } })).merchantId,
    testId,
    label: "m",
  });
  await prisma.product.update({ where: { id: product.id }, data: { tags: ["free_delivery"] } });
  const marketVariant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const market = cookieBrowser(base);
  const phone = `07715${digits}`;
  await registerTestShopper(market.request, prisma, phone);
  const home = await addHomeAddress(market.request, prisma, phone);
  const added = await market.request("/market/cart/items", {
    method: "POST",
    body: { productId: product.id, variantId: marketVariant.id, quantity: 1 },
  });
  assert.equal(added.status, 200, JSON.stringify(added.payload));
  const summary = (await market.request(`/market/checkout/${listed.slug}?addressId=${home.id}`))
    .payload;
  assert.equal(summary.delivery.available, true, JSON.stringify(summary));
  assert.equal(summary.delivery.free, true);
  assert.equal(summary.totalIqd, summary.subtotalIqd, "no fee in the total");

  // ---------- 6. free over the merchant's amount, after the discount (ق-524) ----------
  const setFrom = (slug, fromIqd, token = store.token) =>
    request(`/merchant/stores/${slug}/free-delivery`, { method: "PUT", token, body: { fromIqd } });
  const publicFrom = async () =>
    (await request(`/store/${store.slug}/public-config`)).payload.freeDeliveryFromIqd;
  assert.equal(await publicFrom(), undefined, "nothing is promised until he sets it");
  for (const wrong of [0, -5, 1.5, "30000"])
    assert.equal((await setFrom(store.slug, wrong)).status, 422, `refused: ${wrong}`);
  assert.equal((await setFrom(store.slug, 30000, "")).status, 401);
  assert.equal((await setFrom(listed.slug, 30000)).status, 403, "another store's");
  assert.deepEqual((await setFrom(store.slug, 30000)).payload, { fromIqd: 30000 });
  const read = await request(`/merchant/stores/${store.slug}/free-delivery`, store);
  assert.deepEqual(read.payload, { fromIqd: 30000 });
  assert.equal(await publicFrom(), 30000);

  const under = await buy([plain.id], "under", undefined, 2);
  assert.deepEqual([under.order.deliveryFeeIqd, under.order.totalIqd], [3000, 23000]);
  const reached = await buy([plain.id], "reached", undefined, 3);
  assert.deepEqual([reached.order.deliveryFeeIqd, reached.order.totalIqd], [0, 30000]);
  assert.equal((await buy([free.id], "tag-alone")).order.deliveryFeeIqd, 0, "the tag alone");
  assert.equal((await buy([free.id, plain.id], "both", undefined, 2)).order.deliveryFeeIqd, 0);
  await prisma.coupon.create({
    data: {
      ...{ storeId: store.id, code: "LESS", codeNormalized: "LESS" },
      ...{ kind: "fixed", amountOffIqd: 1000 },
    },
  });
  const less = await buy([plain.id], "less", "LESS", 3);
  assert.deepEqual([less.order.deliveryFeeIqd, less.order.totalIqd], [3000, 32000]);
  assert.equal((await setFrom(store.slug, null)).payload.fromIqd, null);
  assert.equal((await buy([plain.id], "off", undefined, 3)).order.deliveryFeeIqd, 3000);

  // ---------- 7. the market quotes what the store's checkout charges ----------
  await prisma.product.update({ where: { id: product.id }, data: { tags: [] } });
  const price = marketVariant.priceIqd;
  const quote = () => market.request(`/market/checkout/${listed.slug}?addressId=${home.id}`);
  const fee = (await quote()).payload.delivery.amountIqd;
  assert.ok(fee > 0);
  const lineId = (await market.request("/market/cart")).payload.stores[0].lines[0].id;
  const setQuantity = (quantity) =>
    market.request(`/market/cart/items/${lineId}`, { method: "PATCH", body: { quantity } });
  assert.equal((await setQuantity(3)).status, 200);
  const freeDeliveryFromIqd = price * 3;
  await prisma.store.update({ where: { id: listed.id }, data: { freeDeliveryFromIqd } });
  const whole = (await quote()).payload;
  assert.deepEqual([whole.delivery.free, whole.delivery.leftToFreeIqd], [true, 0]);
  assert.equal(whole.totalIqd, price * 3);
  await prisma.productBundle.create({
    data: {
      ...{ storeId: listed.id, name: "ثلاث قطع", priceIqd: price * 3 - 1000 },
      items: { create: [{ variantId: marketVariant.id, quantity: 3, position: 0 }] },
    },
  });
  const bundled = (await quote()).payload;
  assert.equal(bundled.bundleSavingIqd, 1000);
  assert.deepEqual([bundled.delivery.free, bundled.delivery.leftToFreeIqd], [false, 1000]);
  assert.equal(bundled.totalIqd, price * 3 - 1000 + fee);
  const cartSays = (await market.request("/market/cart")).payload.stores[0];
  assert.equal(cartSays.leftToFreeIqd, 1000, "the cart says what is left");
  const ordered = await market.request(`/market/checkout/${listed.slug}`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-market` },
    body: { addressId: home.id, fulfilment: "delivery", paymentMethodCode: "cod" },
  });
  assert.equal(ordered.status, 201, JSON.stringify(ordered.payload));
  assert.equal(ordered.payload.order.totalIqd, bundled.totalIqd, "quoted is charged");

  console.log(JSON.stringify({ suite: "free-delivery", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
