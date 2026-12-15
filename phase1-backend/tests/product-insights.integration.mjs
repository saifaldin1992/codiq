/**
 * Ideas study ك-7 — one product's own page for the merchant, end to end:
 *
 *   1. per variant: units sold, goods, and the goods profit — completed orders only; open,
 *      cancelled and returned orders count for nothing, a line sold before a cost was entered is
 *      reported as uncosted (never guessed);
 *   2. the rating: visible reviews only — a hidden or withdrawn one is out of the average;
 *   3. the latest orders holding the product, newest first, every status, at most ten;
 *   4. walls: an employee without catalog.products.update is refused (the profit is private),
 *      another store's product is not found.
 *
 * Run: pnpm product-insights:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireOrderStaff, sellLines } from "./helpers/order-staff.mjs";

const testId = `pins-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-insights-test-secret-only-not-for-production"
);

try {
  const { id: storeId, slug, token } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "ProductInsightsPass!2026",
  });
  const store = { id: storeId };
  const catalog = `/merchant/stores/${slug}/catalog/products`;
  const makeProduct = async (sku, priceIqd) => {
    const created = await request(catalog, {
      method: "POST",
      token,
      body: { sku, name: `منتج ${sku}`, priceIqd, stockQuantity: 500, isActive: true },
    });
    assert.equal(created.status, 201, JSON.stringify(created.payload));
    return created.payload.product;
  };
  const shirt = await makeProduct(`${testId}-SHIRT`, 10000);
  const mug = await makeProduct(`${testId}-MUG`, 3000);
  const variantOf = async (product) =>
    (await prisma.productVariant.findFirstOrThrow({ where: { productId: product.id } })).id;
  const shirtVariant = await variantOf(shirt);
  const mugVariant = await variantOf(mug);
  const insightsOf = (product) => `${catalog}/${product.id}/insights`;

  // A product never sold: the page is there, and every figure is zero.
  const fresh = await request(insightsOf(shirt), { token });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.payload));
  assert.equal(fresh.payload.insights.variants.length, 1);
  assert.equal(fresh.payload.insights.variants[0].unitsSold, 0);
  assert.deepEqual(fresh.payload.insights.rating, { average: null, count: 0 });
  assert.deepEqual(fresh.payload.insights.recentOrders, []);

  let shoppers = 0;
  const newCustomer = () =>
    prisma.customer.create({
      data: {
        storeId: store.id,
        fullName: `زبون الأداء ${++shoppers}`,
        passwordHash: "not-a-real-hash",
        phoneNormalized: `+96478${String(Date.now()).slice(-6)}${shoppers}`,
        isGuest: false,
      },
    });
  const customer = await newCustomer();
  let seq = 0;
  const sell = (lines, status = "completed") => {
    seq += 1;
    const order = {
      storeId: store.id,
      customerId: customer.id,
      orderNumber: `${testId}-${seq}`,
      status,
      createdAt: new Date(Date.now() - (100 - seq) * 60_000),
    };
    return sellLines(prisma, order, lines);
  };
  const shirtLine = (quantity) => ({
    product: shirt,
    variantId: shirtVariant,
    unitPriceIqd: 10000,
    quantity,
  });
  const mugLine = { product: mug, variantId: mugVariant, unitPriceIqd: 3000, quantity: 7 };

  // ── 1. sold before a cost, then after one ────────────────────────────────
  const first = await sell([shirtLine(1), mugLine]); // uncosted shirt
  const costSet = await request(`${catalog}/${shirt.id}/costs`, {
    method: "PUT",
    token,
    body: { costs: [{ variantId: shirtVariant, costIqd: 4000 }] },
  });
  assert.equal(costSet.status, 200, JSON.stringify(costSet.payload));
  const second = await sell([shirtLine(2)]);
  await sell([shirtLine(5)], "cancelled");
  await sell([shirtLine(5)], "returned");
  await sell([shirtLine(3)], "processing");
  for (let index = 0; index < 9; index += 1) await sell([mugLine]); // never the shirt

  const page = await request(insightsOf(shirt), { token });
  assert.equal(page.status, 200, JSON.stringify(page.payload));
  const { insights } = page.payload;
  assert.equal(page.payload.storeSlug, slug);
  assert.deepEqual(insights.variants[0], {
    variantId: shirtVariant,
    name: insights.variants[0].name,
    priceIqd: 10000,
    unitsSold: 3,
    goodsIqd: 30000,
    costedGoodsIqd: 20000,
    uncostedGoodsIqd: 10000,
    costIqd: 8000,
    profitIqd: 12000,
  });
  assert.equal(JSON.stringify(insights).includes(mug.id), false, "nothing of another product");

  // ── 2. the rating ────────────────────────────────────────────────────────
  // One review per shopper per product: each review its own shopper.
  const review = async (rating, extra = {}) =>
    prisma.productReview.create({
      data: {
        storeId: store.id,
        productId: shirt.id,
        customerId: (await newCustomer()).id,
        orderId: second.id,
        rating,
        body: "نص",
        ...extra,
      },
    });
  await review(5);
  await review(4);
  await review(1, { hiddenAt: new Date(), hiddenReason: "لغة" });
  await review(1, { withdrawnAt: new Date() });
  const rated = (await request(insightsOf(shirt), { token })).payload.insights;
  assert.deepEqual(rated.rating, { average: 4.5, count: 2 });

  // ── 3. the latest orders holding it ──────────────────────────────────────
  assert.deepEqual(
    rated.recentOrders.map((order) => [order.orderNumber, order.status, order.quantity]),
    [
      [`${testId}-5`, "processing", 3],
      [`${testId}-4`, "returned", 5],
      [`${testId}-3`, "cancelled", 5],
      [`${testId}-2`, "completed", 2],
      [`${testId}-1`, "completed", 1],
    ]
  );
  assert.equal(rated.recentOrders[4].id, first.id);
  for (let index = 0; index < 8; index += 1) await sell([shirtLine(1)], "new");
  const capped = (await request(insightsOf(shirt), { token })).payload.insights;
  assert.equal(capped.recentOrders.length, 10, "ten at most");
  assert.equal(capped.recentOrders[0].orderNumber, `${testId}-${seq}`);

  // ── 4. walls ─────────────────────────────────────────────────────────────
  const staffToken = await hireOrderStaff(request, base, { slug, token, testId });
  const refused = await request(insightsOf(shirt), { token: staffToken });
  assert.equal(refused.status, 403, JSON.stringify(refused.payload));

  const stranger = await request(
    `${catalog}/00000000-0000-4000-8000-000000000000/insights`,
    { token }
  );
  assert.equal(stranger.status, 404, JSON.stringify(stranger.payload));
  const otherStore = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: `+96479${String(Date.now()).slice(-8)}`,
    password: "ProductInsightsPass!2026",
  });
  const foreignProduct = await prisma.product.create({
    data: { storeId: otherStore.id, sku: `${otherStore.slug}-X`, name: "غريب", priceIqd: 1000 },
  });
  // (its default variant comes with it, from the trigger)
  assert.equal(await prisma.productVariant.count({ where: { productId: foreignProduct.id } }), 1);
  const crossed = await request(insightsOf(foreignProduct), { token });
  assert.equal(crossed.status, 404, "another merchant's product is not found");

  console.log(
    JSON.stringify(
      { suite: "product-insights", status: "passed", variants: capped.variants },
      null,
      2
    )
  );
} finally {
  server.close();
  await prisma.$disconnect();
}
