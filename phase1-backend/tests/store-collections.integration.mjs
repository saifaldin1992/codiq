/**
 * Phase 33 (ق-271, ق-279) — the store's hand-picked collections.
 *
 *   1. THE MERCHANT CURATES: creates a collection, orders its products by hand, renames it;
 *   2. A COLLECTION NEVER CROSSES STORES: another store's product is a named 422, and a row that
 *      pairs two stores is refused by the database itself; another merchant cannot touch it;
 *   3. THE SHOPPER SEES WHAT MAY BE SHOWN: the active collections, each rail in the merchant's
 *      order, a hidden product dropped, a switched-off collection gone (404, not an empty rail),
 *      and never through another store's address;
 *   4. The front page has a «collections» block the merchant can place;
 *   5. Twenty collections is the cap; deleting one takes its items with it.
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `scoll-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const { server, request, prisma } = await startTestApi(
  "store-collections-test-secret-only-not-for-production"
);
const password = "CollectionsPass123!Strong";

async function makeStore(tag, phonePrefix, productCount) {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag,
    phone: `${phonePrefix}${suffix}`,
    password,
  });
  const products = [];
  for (let n = 1; n <= productCount; n += 1) {
    products.push(
      await prisma.product.create({
        data: {
          storeId: store.id,
          sku: `${testId}-${tag}-${n}`,
          name: `منتج ${tag}${n}`,
          priceIqd: 1000 * n,
          stockQuantity: 5,
        },
        select: { id: true },
      })
    );
  }
  return { ...store, products: products.map((product) => product.id) };
}

const merchantPath = (store, rest = "") => `/merchant/stores/${store.slug}/collections${rest}`;
const rail = (store, collectionId) =>
  request(`/store/${store.slug}/products?collectionId=${collectionId}&limit=24`);

try {
  const a = await makeStore("a", "077", 3);
  const b = await makeStore("b", "075", 1);

  // 1. The merchant curates.
  const created = await request(merchantPath(a), {
    method: "POST",
    token: a.token,
    body: { title: "  عروض العيد  " },
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const collection = created.payload.collection;
  assert.equal(collection.title, "عروض العيد", "the title is trimmed");
  const [p1, p2, p3] = a.products;
  const chosen = await request(merchantPath(a, `/${collection.id}/products`), {
    method: "PUT",
    token: a.token,
    body: { productIds: [p3, p1] },
  });
  assert.equal(chosen.status, 200, JSON.stringify(chosen.payload));
  assert.deepEqual(
    chosen.payload.collection.products.map((product) => product.id),
    [p3, p1],
    "the merchant's order is kept"
  );
  const renamed = await request(merchantPath(a, `/${collection.id}`), {
    method: "PATCH",
    token: a.token,
    body: { title: "هدايا" },
  });
  assert.equal(renamed.payload.collection.title, "هدايا");
  const duplicate = await request(merchantPath(a, `/${collection.id}/products`), {
    method: "PUT",
    token: a.token,
    body: { productIds: [p1, p1] },
  });
  assert.equal(duplicate.status, 422, "a product is listed once");

  // 2. A collection never crosses stores.
  const foreign = await request(merchantPath(a, `/${collection.id}/products`), {
    method: "PUT",
    token: a.token,
    body: { productIds: [p2, b.products[0]] },
  });
  assert.equal(foreign.status, 422, JSON.stringify(foreign.payload));
  assert.equal(foreign.payload.error.code, "COLLECTION_PRODUCT_NOT_FOUND");
  const forged = await prisma.$executeRaw`
    INSERT INTO store_collection_products (collection_id, store_id, product_id)
    VALUES (${collection.id}::uuid, ${a.id}::uuid, ${b.products[0]}::uuid)`.catch((error) => error);
  assert.ok(forged instanceof Error, "the database refuses an item from another store");
  const theirs = await request(merchantPath(b, `/${collection.id}`), {
    method: "PATCH",
    token: b.token,
    body: { title: "استيلاء" },
  });
  assert.equal(theirs.status, 404, "another merchant's collection does not exist for him");
  const throughA = await request(merchantPath(a, `/${collection.id}`), {
    method: "DELETE",
    token: b.token,
  });
  assert.ok([403, 404].includes(throughA.status), "nor can he reach it through A's address");

  // 3. The shopper sees what may be shown.
  const listed = await request(`/store/${a.slug}/collections`);
  assert.deepEqual(
    listed.payload.collections.map((row) => row.title),
    ["هدايا"],
    "the shopper lists the active collection"
  );
  // م-7: a collection is a menu link (its own campaign page) only once the merchant says so.
  assert.equal(listed.payload.collections[0].showInMenu, false, "a rail only by default");
  const inMenu = await request(merchantPath(a, `/${collection.id}`), {
    method: "PATCH",
    token: a.token,
    body: { showInMenu: true },
  });
  assert.equal(inMenu.payload.collection.showInMenu, true);
  const menu = (await request(`/store/${a.slug}/collections`)).payload.collections;
  assert.deepEqual(menu, [{ id: collection.id, title: "هدايا", showInMenu: true }]);
  const notBoolean = await request(merchantPath(a, `/${collection.id}`), {
    method: "PATCH",
    token: a.token,
    body: { showInMenu: "yes" },
  });
  assert.equal(notBoolean.status, 422, "the switch is a boolean");
  const shown = await rail(a, collection.id);
  assert.equal(shown.status, 200, JSON.stringify(shown.payload));
  assert.deepEqual(
    shown.payload.products.map((product) => product.id),
    [p3, p1],
    "the rail is in the merchant's order"
  );
  assert.equal((await rail(b, collection.id)).status, 404, "never through another store");
  await prisma.product.update({ where: { id: p3 }, data: { isActive: false } });
  assert.deepEqual(
    (await rail(a, collection.id)).payload.products.map((product) => product.id),
    [p1],
    "a hidden product leaves the rail"
  );
  await request(merchantPath(a, `/${collection.id}`), {
    method: "PATCH",
    token: a.token,
    body: { isActive: false },
  });
  assert.deepEqual((await request(`/store/${a.slug}/collections`)).payload.collections, []);
  assert.equal((await rail(a, collection.id)).status, 404, "a switched-off collection is gone");

  // 4. The front page has a place for them.
  const config = await request(`/store/${a.slug}/public-config`);
  assert.equal(config.status, 200, JSON.stringify(config.payload));
  assert.ok(
    JSON.stringify(config.payload).includes('"key":"collections"'),
    "the front page carries a collections block"
  );

  // 5. The cap, and deletion.
  for (let n = 2; n <= 20; n += 1) {
    const more = await request(merchantPath(a), {
      method: "POST",
      token: a.token,
      body: { title: `مجموعة ${n}` },
    });
    assert.equal(more.status, 201, JSON.stringify(more.payload));
  }
  const over = await request(merchantPath(a), {
    method: "POST",
    token: a.token,
    body: { title: "واحدة زائدة" },
  });
  assert.equal(over.status, 409);
  assert.equal(over.payload.error.code, "COLLECTION_LIMIT_REACHED");
  const removed = await request(merchantPath(a, `/${collection.id}`), {
    method: "DELETE",
    token: a.token,
  });
  assert.equal(removed.status, 204);
  const leftovers = await prisma.storeCollectionProduct.count({
    where: { collectionId: collection.id },
  });
  assert.equal(leftovers, 0, "its items go with it");

  console.log(JSON.stringify({ suite: "store-collections", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
