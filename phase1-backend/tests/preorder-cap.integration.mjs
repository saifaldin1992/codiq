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
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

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

  // A shopper of the store, with an address; a refused checkout leaves its lines in the cart.
  const buyer = storefrontBuyer({
    request,
    prisma,
    base,
    slug,
    testId,
    password: "PreorderShopper!2026",
  });
  const { shopper, pay } = buyer;
  const add = (who, quantity) => buyer.add(who, product.id, variant.id, quantity);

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

  // 5. ق-319: the merchant's manual order obeys the cap too, unless he overrides it on purpose —
  // and the override is written on the order. Two are booked, one is left; he asks for two.
  const manual = (over, key) =>
    request(`/merchant/stores/${slug}/manual-orders`, {
      method: "POST",
      token,
      body: {
        idempotencyKey: `${testId}-${key}`,
        customer: { fullName: "زبون الهاتف", phone: `0790${String(Date.now()).slice(-7)}` },
        fulfilment: "pickup",
        items: [{ variantId: variant.id, quantity: 2 }],
        ...(over ? { overPreorderCap: true } : {}),
      },
    });
  const held = await manual(false, "manual-1");
  assert.equal(held.status, 422, JSON.stringify(held.payload));
  assert.equal(held.payload.error.code, "PREORDER_CAP_REACHED");
  assert.equal(held.payload.error.lines[0].available, 1, "he is told what is left");
  const forced = await manual(true, "manual-2");
  assert.equal(forced.status, 201, JSON.stringify(forced.payload));
  const created = await prisma.orderStatusEvent.findFirstOrThrow({
    where: { orderId: forced.payload.order.id, toStatus: "new" },
  });
  assert.match(created.note ?? "", /تجاوز سقف الحجز/, "the override is on the order");

  console.log("pre-order cap: set, enforced at checkout and on manual orders, freed, shown — passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
