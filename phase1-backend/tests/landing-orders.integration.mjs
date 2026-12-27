/**
 * Ideas study م-1 — the product page as an ad landing page, under the owner's decisions of
 * 2026-12-14:
 *
 *   · an optional template: off, on every product, or on the products the merchant marks;
 *   · switching it on asks for guest checkout with it — it cannot stand without it;
 *   · cash on delivery only, for now;
 *   · THE CART: a guest's order holds this product ALONE — not what he browsed into his cookie
 *     cart (that stays where it was), not what an earlier refused checkout left on his shadow
 *     row. (A signed-in shopper's product joins the cart he has: the page uses the ordinary
 *     «أضف إلى السلة» for him, so nothing new runs on the server.)
 *
 * Run: pnpm landing-orders:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";

const testId = `land-${Date.now()}`;
const digits = String(Date.now()).slice(-6);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "landing-orders-test-secret-only-not-for-production"
);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "LandingOrders!2026",
  });
  const slug = store.slug;
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const productOf = async (sku, priceIqd) => {
    const product = await prisma.product.create({
      data: { storeId: store.id, sku, name: `منتج ${sku}`, priceIqd, stockQuantity: 20 },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id },
    });
    return { product, variant };
  };
  const advertised = await productOf(`${testId}-AD`, 25000);
  const other = await productOf(`${testId}-OT`, 7000);
  const leftover = await productOf(`${testId}-LO`, 7000);
  const settings = (body) =>
    request(`/merchant/stores/${slug}/storefront`, { method: "PUT", token: store.token, body });
  const landingFlag = async (productId) =>
    (await request(`/store/${slug}/products/${productId}`)).payload.product.landing;
  const phone = `07712${digits}`;
  const form = (variantId, extra = {}) => ({
    variantId,
    quantity: 2,
    fullName: "ضيف الإعلان",
    phone,
    governorate: "Baghdad",
    city: "بغداد",
    fullAddress: "حي الجامعة، زقاق ٤، دار ١٢",
    ...extra,
  });
  const order = (shopper, body, key) =>
    shopper.request(`/store/${slug}/checkout/landing`, {
      method: "POST",
      headers: { "idempotency-key": key },
      body,
    });
  const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

  // ---------- on in a new store (ق-465); off, the page is plain and the door refuses ----------
  assert.equal(await landingFlag(advertised.product.id), true, "a new store starts with the form");
  assert.equal((await settings({ productLandingMode: "off" })).status, 200);
  assert.equal(await landingFlag(advertised.product.id), false);
  const shut = await order(cookieBrowser(base), form(advertised.variant.id), `${testId}-k0`);
  assert.equal(shut.status, 422, JSON.stringify(shut.payload));
  assert.equal(shut.payload.error.code, "LANDING_NOT_ENABLED");
  assert.equal(
    await prisma.customer.count({ where: { storeId: store.id, isGuest: true } }),
    0,
    "a refused product creates no customer row"
  );

  // ---------- the template stands on guest checkout ----------
  const guestOff = await settings({ guestCheckoutEnabled: false });
  assert.equal(guestOff.status, 200, JSON.stringify(guestOff.payload));
  const alone = await settings({ productLandingMode: "all" });
  assert.equal(alone.status, 422, JSON.stringify(alone.payload));
  assert.equal(alone.payload.error.code, "LANDING_NEEDS_GUEST_CHECKOUT");
  const both = await settings({ productLandingMode: "selected", guestCheckoutEnabled: true });
  assert.equal(both.status, 200, JSON.stringify(both.payload));
  assert.equal(both.payload.storefront.productLandingMode, "selected");
  const closeGuest = await settings({ guestCheckoutEnabled: false });
  assert.equal(closeGuest.status, 422, "guest checkout cannot close under a live template");
  assert.equal(closeGuest.payload.error.code, "LANDING_NEEDS_GUEST_CHECKOUT");
  await assert.rejects(
    prisma.store.update({ where: { id: store.id }, data: { guestCheckoutEnabled: false } }),
    /stores_product_landing_needs_guest_checkout/,
    "the database holds the same rule"
  );

  // ---------- mode «selected»: only the marked product ----------
  assert.equal(await landingFlag(advertised.product.id), false, "not marked yet");
  const marked = await request(
    `/merchant/stores/${slug}/catalog/products/${advertised.product.id}`,
    {
      method: "PATCH",
      token: store.token,
      body: { landingEnabled: true },
    }
  );
  assert.equal(marked.status, 200, JSON.stringify(marked.payload));
  assert.equal(marked.payload.product.landingEnabled, true);
  assert.equal(await landingFlag(advertised.product.id), true);
  assert.equal(await landingFlag(other.product.id), false, "the unmarked product is a plain page");
  await clearLimits();
  const unmarked = await order(cookieBrowser(base), form(other.variant.id), `${testId}-k1`);
  assert.equal(unmarked.payload.error.code, "LANDING_NOT_ENABLED");

  // ---------- a guest orders: this product alone, his cookie cart untouched ----------
  const guest = cookieBrowser(base);
  await clearLimits();
  const browsed = await guest.request(`/store/${slug}/cart/items`, {
    method: "POST",
    body: { variantId: other.variant.id, quantity: 1 },
  });
  assert.equal(browsed.status, 200, JSON.stringify(browsed.payload));
  await clearLimits();
  const first = await order(guest, form(advertised.variant.id), `${testId}-k2`);
  assert.equal(first.status, 201, JSON.stringify(first.payload));
  const placed = first.payload.order;
  assert.deepEqual(
    placed.items.map((item) => [item.variantId, item.quantity]),
    [[advertised.variant.id, 2]],
    "the order holds the advertised product alone"
  );
  assert.equal(placed.totalIqd, 2 * 25000 + 3000);
  assert.equal(placed.paymentMethodCode, "cod", "cash on delivery");
  assert.equal(placed.customerName, "ضيف الإعلان");
  const cookieCart = await guest.request(`/store/${slug}/cart`);
  assert.deepEqual(
    cookieCart.payload.cart.items.map((item) => item.variantId),
    [other.variant.id],
    "what he browsed stays in his own cart"
  );

  // ---------- a second tap is the same order ----------
  await clearLimits();
  const again = await order(guest, form(advertised.variant.id), `${testId}-k2`);
  assert.equal(again.status, 200, JSON.stringify(again.payload));
  assert.equal(again.payload.order.id, placed.id);

  // ---------- a returning guest: leftovers on his shadow row do not ride along ----------
  const shadowId = first.payload.account.id;
  // His row's cart already holds what he browsed (moved there with his session); a refused
  // checkout from another device could leave a line like this one too.
  const leftoverCart = await prisma.shoppingCart.findFirstOrThrow({
    where: { storeId: store.id, customerId: shadowId, ownerKind: "customer", status: "active" },
  });
  await prisma.cartItem.create({
    data: {
      cartId: leftoverCart.id,
      storeId: store.id,
      productId: leftover.product.id,
      variantId: leftover.variant.id,
      quantity: 3,
      priceSnapshotIqd: 7000,
    },
  });
  await clearLimits();
  const second = await order(
    cookieBrowser(base),
    form(advertised.variant.id, { quantity: 1 }),
    `${testId}-k3`
  );
  assert.equal(second.status, 201, JSON.stringify(second.payload));
  const { customerId } = await prisma.storeOrder.findUniqueOrThrow({
    where: { id: second.payload.order.id },
  });
  assert.equal(customerId, shadowId, "the same phone, the same customer");
  assert.deepEqual(
    second.payload.order.items.map((item) => [item.variantId, item.quantity]),
    [[advertised.variant.id, 1]],
    "only this product — not the leftover line"
  );

  // ---------- a refused order leaves nothing on the shadow row ----------
  await clearLimits();
  const nowhere = await order(
    cookieBrowser(base),
    form(advertised.variant.id, { governorate: "Basra" }),
    `${testId}-k4`
  );
  assert.ok(nowhere.status >= 400, JSON.stringify(nowhere.payload));
  assert.equal(
    await prisma.cartItem.count({
      where: { cart: { customerId: shadowId, ownerKind: "customer", status: "active" } },
    }),
    0,
    "the line was that order's and nobody else's"
  );

  // ---------- an account's phone signs in: its cart is the ordinary one ----------
  await prisma.customer.create({
    data: {
      storeId: store.id,
      fullName: "صاحب حساب",
      phone: `07812${digits}`,
      phoneNormalized: `+9647812${digits}`,
      isGuest: false,
      passwordHash: "x",
    },
  });
  await clearLimits();
  const account = await order(
    cookieBrowser(base),
    form(advertised.variant.id, { phone: `07812${digits}` }),
    `${testId}-k5`
  );
  assert.equal(account.status, 409, JSON.stringify(account.payload));
  assert.equal(account.payload.error.code, "CUSTOMER_ACCOUNT_EXISTS");

  console.log("landing orders: template, guest rule, the product alone, replay — ok");
} finally {
  server.close();
  await prisma.$disconnect();
}
