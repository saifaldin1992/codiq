/**
 * Ideas study م-4 — a bundle: several products for one price, behind one link. Under the
 * owner's decision of 2026-12-14 its saving is spread over its lines in proportion to their
 * price, the remainder on the last line, and each share is stored on the order line.
 *
 * The merchant writes a bundle (refused when it saves nothing, or names another store's product);
 * the shopper opens its page, his cart shows the saving, and the checkout charges exactly that:
 * the order's discount, each line's share, the coupon on what is left after the bundle.
 *
 * Run: pnpm bundles:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";

const testId = `bndl-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-bundles-test-secret-only-not-for-production"
);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "ProductBundles!2026",
  });
  const other = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `+96478${String(Date.now()).slice(-8)}`,
    password: "ProductBundles!2026",
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const variantOf = async (storeId, sku, priceIqd) => {
    const product = await prisma.product.create({
      data: { storeId, sku, name: `منتج ${sku}`, priceIqd, stockQuantity: 20 },
    });
    return prisma.productVariant.findFirstOrThrow({ where: { productId: product.id } });
  };
  const perfume = await variantOf(store.id, `${testId}-P`, 10000);
  const soap = await variantOf(store.id, `${testId}-S`, 5000);
  const foreign = await variantOf(other.id, `${testId}-F`, 5000);
  const write = (method, path, body) =>
    request(`/merchant/stores/${store.slug}/bundles${path}`, { method, token: store.token, body });
  const body = {
    name: "عطر وصابونتان",
    priceIqd: 15000,
    items: [
      { variantId: perfume.id, quantity: 1 },
      { variantId: soap.id, quantity: 2 },
    ],
  };

  // ---------- the merchant writes it; a bundle that saves nothing is refused ----------
  const dear = await write("POST", "", { ...body, priceIqd: 20000 });
  assert.equal(dear.status, 422, JSON.stringify(dear.payload));
  assert.equal(dear.payload.error.code, "BUNDLE_PRICE_NOT_LOWER");
  const stranger = await write("POST", "", {
    ...body,
    items: [body.items[0], { variantId: foreign.id, quantity: 1 }],
  });
  assert.equal(stranger.payload.error.code, "BUNDLE_PRODUCT_UNAVAILABLE", "another store's");
  const twice = await write("POST", "", { ...body, items: [body.items[0], body.items[0]] });
  assert.equal(twice.status, 422, "the same product twice");
  const created = await write("POST", "", body);
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const bundle = created.payload.bundle;
  assert.equal(bundle.listTotalIqd, 20000);
  assert.equal(bundle.savingIqd, 5000);
  const list = await request(`/merchant/stores/${store.slug}/bundles`, { token: store.token });
  assert.deepEqual(
    list.payload.bundles.map((entry) => entry.id),
    [bundle.id]
  );

  // ---------- the shopper's page ----------
  const page = await request(`/store/${store.slug}/bundles/${bundle.id}`);
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  assert.equal(page.payload.bundle.priceIqd, 15000);
  assert.equal(page.payload.bundle.savingIqd, 5000);
  assert.ok(page.payload.bundle.items.every((item) => item.isAvailable));

  // ---------- his cart holds it whole: the saving shows before he pays ----------
  const shopper = cookieBrowser(base);
  const add = async (variantId, quantity) => {
    await clearLimits();
    const added = await shopper.request(`/store/${store.slug}/cart/items`, {
      method: "POST",
      body: { variantId, quantity },
    });
    assert.equal(added.status, 200, JSON.stringify(added.payload));
    return added.payload.cart;
  };
  await add(perfume.id, 1);
  let preview = await shopper.request(`/store/${store.slug}/cart/bundles`);
  assert.equal(preview.payload.totalIqd, 0, "half a bundle saves nothing");
  const cart = await add(soap.id, 2);
  preview = await shopper.request(`/store/${store.slug}/cart/bundles`);
  assert.equal(preview.payload.totalIqd, 5000);
  const lineOf = (variantId) => cart.items.find((item) => item.variantId === variantId).id;
  // 5,000 × 10,000/20,000 = 2,500 on the perfume; the soap, last, takes the rest.
  assert.deepEqual(preview.payload.lines, {
    [lineOf(perfume.id)]: 2500,
    [lineOf(soap.id)]: 2500,
  });

  // ---------- the checkout charges exactly that, the coupon on what is left ----------
  await prisma.coupon.create({
    data: {
      storeId: store.id,
      code: "TEN",
      codeNormalized: "TEN",
      kind: "percent",
      percentOff: 10,
    },
  });
  await clearLimits();
  // the preview the checkout page shows must be the checkout's own number
  const couponPreview = await shopper.request(`/store/${store.slug}/cart/coupon-preview`, {
    method: "POST",
    body: { couponCode: "TEN" },
  });
  assert.equal(couponPreview.status, 200, JSON.stringify(couponPreview.payload));
  assert.equal(couponPreview.payload.preview.discountIqd, 1500, "the coupon on what is left");
  const placed = await shopper.request(`/store/${store.slug}/checkout/guest`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-k1` },
    body: {
      cartVersion: cart.version,
      fullName: "زبون الحزمة",
      phone: `07714${digits}`,
      address: {
        recipientName: "زبون الحزمة",
        fullAddress: "الكرادة، شارع ٦٢",
        city: "بغداد",
        governorate: "Baghdad",
        phoneContact: `07714${digits}`,
      },
      paymentMethodCode: "cod",
      couponCode: "TEN",
    },
  });
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const order = placed.payload.order;
  assert.equal(order.subtotalIqd, 20000);
  // the bundle's 5,000, then 10% of the 15,000 left: 1,500.
  assert.equal(order.discountIqd, 6500, "the bundle's saving and the coupon's");
  assert.equal(order.totalIqd, 20000 - 6500 + 3000);
  const lines = await prisma.orderItem.findMany({ where: { orderId: order.id } });
  assert.equal(lines.find((line) => line.variantId === perfume.id).discountIqd, 2500);
  assert.equal(lines.find((line) => line.variantId === soap.id).discountIqd, 2500);
  const redemption = await prisma.couponRedemption.findFirstOrThrow({
    where: { orderId: order.id },
  });
  assert.equal(redemption.discountIqd, 1500, "the coupon's own share, not the bundle's");

  // ---------- switched off: no page, no saving ----------
  const off = await write("PUT", `/${bundle.id}`, { ...body, isActive: false });
  assert.equal(off.status, 200, JSON.stringify(off.payload));
  assert.equal((await request(`/store/${store.slug}/bundles/${bundle.id}`)).status, 404);
  const later = cookieBrowser(base);
  await clearLimits();
  await later.request(`/store/${store.slug}/cart/items`, {
    method: "POST",
    body: { variantId: perfume.id, quantity: 1 },
  });
  await clearLimits();
  await later.request(`/store/${store.slug}/cart/items`, {
    method: "POST",
    body: { variantId: soap.id, quantity: 2 },
  });
  const none = await later.request(`/store/${store.slug}/cart/bundles`);
  assert.equal(none.payload.totalIqd, 0);

  // ---------- deleted ----------
  assert.equal((await write("DELETE", `/${bundle.id}`)).status, 204);
  assert.equal((await write("DELETE", `/${bundle.id}`)).status, 404);

  console.log(JSON.stringify({ suite: "product-bundles", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
