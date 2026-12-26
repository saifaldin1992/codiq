/**
 * ق-532 — many prices in one press, and the cost for whom the merchant chooses.
 *
 *   1. The table gives each product with its pieces, prices and costs, a page at a time, and finds
 *      a product by its name.
 *   2. Twenty products change together: the product's own price, each of its sizes, and what the
 *      shop shows. The same request the other way round puts every one back.
 *   3. The price crossed out stays while it is above the new price; one that is not is refused.
 *   4. A price that moved since it was read stops the whole change; so do another store's product
 *      and a product named twice. Nothing is written.
 *   5. A store manager and an order employee read no cost and no profit anywhere until the
 *      merchant turns «الكلفة والربح» on for them; the manager still changes prices.
 *
 * Run: pnpm price-table:test
 */
import assert from "node:assert/strict";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireInRole } from "./helpers/order-staff.mjs";
import { priceAfter } from "../../shared/merchant/price-change.ts";

const testId = `prices-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "price-table-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

try {
  assert.deepEqual(
    [priceAfter(25000, "up", 7), priceAfter(25000, "down", 10), priceAfter(100, "down", 50)],
    [26750, 22500, 50]
  );
  assert.equal(priceAfter(25000, "set", 19900), 19900, "a price written is taken as written");

  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const ask = (method, path, body, token = a.token) =>
    request(`/merchant/stores/${a.slug}${path}`, { method, token, body });
  const add = async (store, name, more = {}) => {
    const made = await request(`/merchant/stores/${store.slug}/catalog/products`, {
      method: "POST",
      token: store.token,
      body: { name, priceIqd: 25000, isActive: true, ...more },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    return made.payload.product;
  };
  const table = async (query = "", token = a.token) => {
    const answer = await ask("GET", `/catalog/price-table?limit=100${query}`, undefined, token);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const change = (products, token) => ask("POST", "/catalog/prices", { products }, token);
  const over = (rows, to, crossed = (row) => row.compareAtPriceIqd) =>
    rows.map((row) => ({
      productId: row.id,
      compareAtPriceIqd: crossed(row),
      variants: row.variants.map(({ id, priceIqd }) => ({
        variantId: id,
        wasIqd: priceIqd,
        toIqd: to(priceIqd),
      })),
    }));
  const pricesOf = (rows) => rows.map((row) => row.variants.map((variant) => variant.priceIqd));

  // 1.
  for (let n = 1; n <= 19; n += 1) await add(a, `منتج رقم ${n}`, { priceIqd: 1000 * n });
  const shirt = await add(a, "قميص كتان");
  const sizes = ["S", "M"].map((size, at) => ({
    size,
    priceIqd: 25000 + at * 5000,
    stockQuantity: 4,
    isActive: true,
  }));
  const made = await ask("PUT", `/catalog/products/${shirt.id}/options`, { combinations: sizes });
  assert.equal(made.status, 200, JSON.stringify(made.payload));
  const small = made.payload.variants[0].id;
  const costs = [{ variantId: small, costIqd: 14000 }];
  assert.equal((await ask("PUT", `/catalog/products/${shirt.id}/costs`, { costs })).status, 200);
  const before = await table();
  assert.equal(before.products.length, 20);
  const found = (await table(`&q=${encodeURIComponent("كتان")}`)).products;
  assert.equal(found.length, 1);
  assert.deepEqual(
    [found[0].stockQuantity, pricesOf(found)[0], found[0].variants.map((one) => one.costIqd)],
    [8, [25000, 30000], [14000, null]]
  );
  const first = await ask("GET", "/catalog/price-table?limit=15");
  const rest = await ask("GET", `/catalog/price-table?limit=15&cursor=${first.payload.nextCursor}`);
  assert.deepEqual([first.payload.products.length, rest.payload.products.length], [15, 5]);

  // 2.
  const up = over(before.products, (price) => priceAfter(price, "up", 10));
  const raised = await change(up);
  assert.equal(raised.status, 200, JSON.stringify(raised.payload));
  assert.equal(raised.payload.products, 20);
  const after = await table();
  assert.deepEqual(
    pricesOf(after.products),
    pricesOf(before.products).map((list) => list.map((price) => priceAfter(price, "up", 10)))
  );
  const own = await prisma.product.findUniqueOrThrow({ where: { id: shirt.id } });
  assert.equal(own.priceIqd, 27500, "the product's own price is its first size's");
  const shop = (await request(`/store/${a.slug}/products/${shirt.id}`)).payload.product;
  assert.deepEqual(
    shop.variants.map((variant) => variant.priceIqd),
    [27500, 33000]
  );
  const back = up.map((step) => ({
    ...step,
    variants: step.variants.map((one) => ({ ...one, wasIqd: one.toIqd, toIqd: one.wasIqd })),
  }));
  assert.equal((await change(back)).status, 200);
  assert.deepEqual(pricesOf((await table()).products), pricesOf(before.products));

  // 3.
  const crossed = await ask("PATCH", `/catalog/products/${shirt.id}`, {
    priceIqd: 20000,
    compareAtPriceIqd: 25000,
  });
  assert.equal(crossed.status, 200, JSON.stringify(crossed.payload));
  const read = async () => (await table(`&q=${encodeURIComponent("كتان")}`)).products;
  assert.equal((await change(over(await read(), () => 22000))).status, 200);
  assert.equal((await read())[0].compareAtPriceIqd, 25000, "still above the price");
  const refused = await change(over(await read(), () => 26000));
  assert.equal(refused.status, 422);
  assert.equal(
    (
      await change(
        over(
          await read(),
          () => 26000,
          () => null
        )
      )
    ).status,
    200
  );
  assert.deepEqual(
    [(await read())[0].compareAtPriceIqd, pricesOf(await read())[0][1]],
    [null, 26000]
  );

  // 4.
  const still = async (products, status, code) => {
    const was = pricesOf((await table()).products);
    const answer = await change(products);
    assert.deepEqual([answer.status, answer.payload.error.code], [status, code]);
    assert.deepEqual(pricesOf((await table()).products), was, "nothing was written");
  };
  const all = over((await table()).products, () => 5000);
  const stale = structuredClone(all);
  stale[7].variants[0].wasIqd += 250;
  await still(stale, 409, "PRICE_CHANGED_SINCE");
  const other = await add(b, "منتج جار");
  const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: other.id } });
  const line = { variantId: variant.id, wasIqd: 25000, toIqd: 1 };
  const theirs = { productId: other.id, compareAtPriceIqd: null, variants: [line] };
  await still([...all, theirs], 404, "RESOURCE_NOT_FOUND");
  await still([...all, all[0]], 422, "DUPLICATE_VARIANT");

  // 5.
  const costDoors = (token) =>
    Promise.all(
      [`/catalog/products/${shirt.id}/costs`, "/marketing/analytics/profit?range=30d"].map(
        async (path) => (await ask("GET", path, undefined, token)).status
      )
    );
  for (const role of ["store_manager", "store_staff"]) {
    const place = { slug: a.slug, token: a.token, testId, tag: role, roleCode: role };
    const employee = await hireInRole(request, base, place);
    assert.deepEqual(await costDoors(employee.token), [403, 403], role);
    const seen = await table("", employee.token);
    assert.equal(seen.withCosts, false);
    assert.ok(!JSON.stringify(seen).includes("costIqd"), `${role} reads no cost`);
    const page = await ask(
      "GET",
      `/catalog/products/${shirt.id}/insights`,
      undefined,
      employee.token
    );
    if (role === "store_manager") {
      assert.equal(page.status, 200);
      assert.ok(!/profit|cost/i.test(JSON.stringify(page.payload)), "nor what it earned");
      assert.equal(
        (
          await change(
            over(await read(), () => 21000),
            employee.token
          )
        ).status,
        200
      );
    } else {
      assert.equal(page.status, 403);
      assert.equal(
        (
          await change(
            over(await read(), () => 1),
            employee.token
          )
        ).status,
        403
      );
    }
    const given = await ask("PUT", `/team/${employee.id}/overrides`, {
      overrides: [{ permissionCode: "catalog.costs.manage", effect: "allow" }],
    });
    assert.equal(given.status, 200, JSON.stringify(given.payload));
    assert.deepEqual(await costDoors(employee.token), [200, 200], `${role} once it is on`);
    assert.equal((await table("", employee.token)).withCosts, true);
  }
  console.log(JSON.stringify({ suite: "price-table", ok: true }));
} finally {
  server.close();
  await prisma.$disconnect();
}
