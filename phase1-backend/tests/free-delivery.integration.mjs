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

  const buy = async (variants, key, couponCode) => {
    const shopper = cookieBrowser(base);
    let cart;
    for (const variantId of variants) {
      await clearLimits();
      const added = await shopper.request(`/store/${store.slug}/cart/items`, {
        method: "POST",
        body: { variantId, quantity: 1 },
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

  console.log(JSON.stringify({ suite: "free-delivery", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
