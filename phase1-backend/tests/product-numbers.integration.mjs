/**
 * ق-537 — how many are left of a product, and how many were sold, as a shopper is told.
 *
 *   1. Nothing is told until the merchant switches it on, and each number has its own switch.
 *   2. Left: on hand less what open orders hold, at the moment it is asked; told only when it is
 *      few (three, or the merchant's own alert), for the product and for each of its sizes.
 *   3. Sold: completed orders only; cancelled, rejected, returned and open ones are not counted.
 *   4. A hidden product, another store's, a pre-order and a broken list of ids.
 *   5. The answer is never kept by a cache.
 *
 * Run: pnpm product-numbers:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantShelf } from "./helpers/merchant-shelf.mjs";
import { sellLines } from "./helpers/order-staff.mjs";

const testId = `numbers-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-numbers-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

try {
  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const { id: storeId } = await prisma.store.findUniqueOrThrow({ where: { slug: a.slug } });
  const { ask, add } = merchantShelf(request, a);
  const numbers = async (...ids) => {
    const answer = await request(`/store/${a.slug}/product-numbers?ids=${ids.join(",")}`);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.products;
  };
  const show = async (body) => {
    const saved = await ask("PUT", "/storefront", body);
    assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  };
  const config = async () => (await request(`/store/${a.slug}/public-config`)).payload;

  const few = await add("شاحن", 3);
  const many = await add("حزام", 40);
  const shirt = await add("قميص", 0);
  const combinations = [
    ["S", 9],
    ["M", 2],
  ].map(([size, stockQuantity]) => ({ size, stockQuantity, priceIqd: 25000, isActive: true }));
  const made = await ask("PUT", `/catalog/products/${shirt.id}/options`, { combinations });
  const [small, medium] = made.payload.variants;
  const only = await prisma.productVariant.findFirstOrThrow({ where: { productId: few.id } });
  let n = 0;
  const order = async (product, variantId, quantity, status, more = {}) => {
    n += 1;
    const line = { product, variantId, quantity, unitPriceIqd: 25000 };
    const its = { storeId, orderNumber: `${testId}-${n}`, status, ...more };
    return sellLines(prisma, its, [line]);
  };

  // ── 1. ───────────────────────────────────────────────────────────────────
  await order(few, only.id, 6, "completed");
  assert.ok(!("productNumbers" in (await config())));
  const off = await numbers(few.id);
  assert.deepEqual([off[0].left, off[0].sold], [null, null], "nothing is told by itself");
  await show({ showStockLeft: true });
  assert.equal((await config()).productNumbers, true);
  assert.deepEqual(
    (await numbers(few.id)).map((row) => [row.left, row.sold]),
    [[3, null]]
  );
  await show({ showStockLeft: false, showSoldCount: true });
  assert.deepEqual(
    (await numbers(few.id)).map((row) => [row.left, row.sold]),
    [[null, 6]]
  );
  await show({ showStockLeft: true });

  // ── 2. ───────────────────────────────────────────────────────────────────
  const hold = async (product, variantId, quantity, status) => {
    const { id: orderId } = await order(product, variantId, quantity, "new");
    const its = { storeId, orderId, productId: product.id, variantId, quantity, status };
    await prisma.inventoryReservation.create({ data: its });
  };
  await hold(few, only.id, 1, "active");
  await hold(few, only.id, 2, "released");
  assert.equal((await numbers(few.id))[0].left, 2, "less what an open order holds, now");
  const table = await ask("GET", "/inventory/table?limit=100");
  const line = table.payload.lines.find((row) => row.productId === few.id);
  assert.equal(line.available, 2, "the merchant's own table says the same");
  const [, shirtNumbers, belt] = await numbers(few.id, shirt.id, many.id);
  assert.equal(shirtNumbers.left, null, "eleven shirts are not few");
  assert.deepEqual(
    new Map(shirtNumbers.options.map((option) => [option.id, option.left])),
    new Map([
      [small.id, null],
      [medium.id, 2],
    ])
  );
  assert.equal(belt.left, null, "a full shelf is not told");
  await prisma.productVariant.updateMany({
    where: { productId: many.id },
    data: { lowStockThreshold: 50 },
  });
  assert.equal((await numbers(many.id))[0].left, 40, "under the alert he set himself");
  await prisma.productVariant.update({ where: { id: only.id }, data: { stockQuantity: 1 } });
  assert.equal((await numbers(few.id))[0].left, null, "none left is not «few left»");

  // ── 3. ───────────────────────────────────────────────────────────────────
  for (const status of ["cancelled", "rejected", "returned", "new"])
    await order(few, only.id, 10, status);
  assert.equal((await numbers(few.id))[0].sold, 6, "completed orders only");
  await order(few, only.id, 4, "completed");
  assert.equal((await numbers(few.id))[0].sold, 10);
  const sale = await order(few, only.id, 5, "completed", { source: "pos" });
  assert.equal((await numbers(few.id))[0].sold, 15, "the till's sales too");
  await prisma.posReturn.create({
    data: {
      ...{ storeId, returnId: crypto.randomUUID(), orderId: sale.id, reason: "other" },
      ...{ refundIqd: 50000, actorKind: "merchant" },
      lines: { create: { orderItemId: sale.items[0].id, quantity: 2 } },
    },
  });
  assert.equal((await numbers(few.id))[0].sold, 13, "less what was brought back");
  const insights = await ask("GET", `/catalog/products/${few.id}/insights`);
  const units = insights.payload.insights.variants.reduce((sum, row) => sum + row.unitsSold, 0);
  assert.equal(units, 13, "the merchant's own page says the same");
  assert.equal((await numbers(many.id))[0].sold, null, "none sold is not told");

  // ── 4. ───────────────────────────────────────────────────────────────────
  await prisma.product.update({ where: { id: many.id }, data: { isActive: false } });
  assert.equal((await numbers(many.id))[0].left, null, "a hidden product");
  await prisma.product.update({ where: { id: shirt.id }, data: { isPreorder: true } });
  assert.deepEqual((await numbers(shirt.id))[0].options, [], "a pre-order has none to run out");
  const other = await request(`/store/${b.slug}/product-numbers?ids=${few.id}`);
  assert.deepEqual(
    other.payload.products.map((row) => [row.left, row.sold]),
    [[null, null]],
    "another store tells nothing of it"
  );
  await prisma.store.update({
    where: { slug: b.slug },
    data: { showStockLeft: true, showSoldCount: true },
  });
  const asked = await request(`/store/${b.slug}/product-numbers?ids=${few.id}`);
  assert.deepEqual([asked.payload.products[0].left, asked.payload.products[0].sold], [null, null]);
  for (const ids of [
    "",
    "abc",
    Array(101)
      .fill(0)
      .map(() => crypto.randomUUID())
      .join(","),
  ])
    assert.equal((await request(`/store/${a.slug}/product-numbers?ids=${ids}`)).status, 400);

  // ── 5. ───────────────────────────────────────────────────────────────────
  const raw = await fetch(`${base}/store/${a.slug}/product-numbers?ids=${few.id}`);
  assert.equal(raw.headers.get("cache-control"), "no-store");
  console.log(JSON.stringify({ suite: "product-numbers", ok: true }));
} finally {
  await prisma.$disconnect();
  server.close();
}
