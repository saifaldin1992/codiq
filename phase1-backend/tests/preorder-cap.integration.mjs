/**
 * Ideas study س-5 — «حجزه 37 · بقي 13»: a cap on a pre-order product.
 *
 *   1. the merchant sets the cap with the product's market fields; a cap on a product that is not
 *      a pre-order is refused, and so is a cap below one;
 *   2. checkout takes units up to the cap and refuses the line past it, naming what is left
 *      (PREORDER_CAP_REACHED) — the stock rule never applied to a pre-order, this does;
 *   3. a cancelled order holds nothing, so cancelling frees its units for the next shopper;
 *   4. the market product page says how many are booked and how many are left.
 *
 * Run: pnpm preorder-cap:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `pcap-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "preorder-cap-test-secret-only-not-for-production"
);

try {
  const {
    id: storeId,
    slug,
    token,
  } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "PreorderCapPass!2026",
  });
  await prisma.store.update({
    where: { id: storeId },
    data: { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() },
  });
  await prisma.deliveryRate.create({
    data: { storeId, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: { storeId, sku: `${testId}-P`, name: "ساعة قادمة", priceIqd: 7000, isActive: true },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id, isDefault: true },
  });

  // 1. the cap travels with the market fields.
  const fieldsPath = `/merchant/stores/${slug}/market-catalog/products/${product.id}`;
  const fields = {
    marketCategoryId: null,
    compareAtPriceIqd: null,
    condition: "new",
    tags: [],
    specs: [],
    isPreorder: true,
    preorderReleaseOn: null,
    preorderShipsBy: null,
    maxPerOrder: null,
  };
  const notPreorder = await request(fieldsPath, {
    method: "PUT",
    token,
    body: { ...fields, isPreorder: false, preorderCap: 3 },
  });
  assert.equal(notPreorder.status, 422, "a cap belongs to a pre-order only");
  const zero = await request(fieldsPath, {
    method: "PUT",
    token,
    body: { ...fields, preorderCap: 0 },
  });
  assert.equal(zero.status, 422, "a cap of zero is refused");
  const saved = await request(fieldsPath, {
    method: "PUT",
    token,
    body: { ...fields, preorderCap: 3 },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.equal(saved.payload.product.preorderCap, 3);

  // A shopper of the store, with an address.
  let seq = 0;
  const shopper = async (n) => {
    const phone = `+9647${String(Date.now() + n).slice(-9)}`;
    const registered = await request(`/store/${slug}/account/register`, {
      method: "POST",
      body: {
        phone,
        email: `${testId}.s${n}@codiq.test`,
        password: "PreorderShopper!2026",
        fullName: `زبون ${n}`,
      },
    });
    assert.equal(registered.status, 201, JSON.stringify(registered.payload));
    const shopperToken = registered.payload.accessToken;
    const address = await request(`/store/${slug}/account/addresses`, {
      method: "POST",
      token: shopperToken,
      body: {
        recipientName: `زبون ${n}`,
        fullAddress: "شارع 1",
        city: "Baghdad",
        governorate: "Baghdad",
        phoneContact: phone,
        isDefault: true,
      },
    });
    assert.equal(address.status, 201, JSON.stringify(address.payload));
    return { token: shopperToken, addressId: address.payload.address.id };
  };
  const add = async (who, quantity) => {
    const added = await request(`/store/${slug}/cart/items`, {
      method: "POST",
      token: who.token,
      body: { productId: product.id, variantId: variant.id, quantity },
    });
    assert.ok([200, 201].includes(added.status), JSON.stringify(added.payload));
  };
  // A refused checkout leaves its lines in the cart, so paying again is a second tap.
  const pay = async (who) => {
    seq += 1;
    const cart = await request(`/store/${slug}/cart`, { token: who.token });
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const response = await fetch(`${base}/store/${slug}/checkout`, {
      method: "POST",
      headers: {
        origin: base,
        authorization: `Bearer ${who.token}`,
        "content-type": "application/json",
        "idempotency-key": `${testId}-key-${String(seq).padStart(4, "0")}`,
      },
      body: JSON.stringify({
        cartVersion: cart.payload.cart.version,
        addressId: who.addressId,
        paymentMethodCode: "cod",
      }),
    });
    return { status: response.status, payload: await response.json() };
  };

  // 2. two units fit, two more do not — one is left, and the refusal says so.
  const first = await shopper(1);
  await add(first, 2);
  const placed = await pay(first);
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const second = await shopper(2);
  await add(second, 2);
  const refused = await pay(second);
  assert.equal(refused.status, 422, JSON.stringify(refused.payload));
  assert.equal(refused.payload.error.code, "PREORDER_CAP_REACHED");
  assert.equal(refused.payload.error.lines[0].available, 1, "one unit is left");

  // 4. the market page counts the booking.
  const page = await request(`/market/products/${product.id}`);
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  assert.deepEqual(page.payload.product.preorder.room, { cap: 3, booked: 2, left: 1 });

  // 3. cancelling the first order frees its two units: the second shopper's two now fit.
  const orderId = placed.payload.order?.id ?? placed.payload.orderId;
  assert.ok(orderId, JSON.stringify(placed.payload));
  await prisma.storeOrder.update({ where: { id: orderId }, data: { status: "cancelled" } });
  const after = await pay(second);
  assert.equal(after.status, 201, JSON.stringify(after.payload));

  console.log("pre-order cap: set, enforced at checkout, freed by cancelling, shown — passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
