/**
 * ق-536 — the products a merchant pins at the front of his store.
 *
 *   1. Up to ten of his own, each once, in his order; another store's product, an eleventh and a
 *      repeated one are refused, and nothing changes.
 *   2. The plain list opens with them, then the newest, and no product comes twice or is lost
 *      however small the page; a category's list opens with those of them that are in it.
 *   3. A search, «newest» and the best sellers keep their own order.
 *   4. One that is hidden or in the bin is not shown, and comes back to its place.
 *   5. The front page has the section first, under the slides, also for a list saved before it.
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const testId = `pins-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const { server, request, prisma } = await startTestApi("pinned-test-secret-only-not-production");
const { resolveHomeSections } = await import("../src/services/storefront-saved-lists.ts");

const makeStore = (tag, prefix) =>
  merchantWithOneStore(request, prisma, {
    ...{ testId, tag, phone: `${prefix}${suffix}`, password: "PinnedPass123!Strong" },
  });
async function stock(store, count, more = {}) {
  const ids = [];
  for (let n = 1; n <= count; n += 1)
    ids.push(
      (
        await prisma.product.create({
          data: {
            ...{ storeId: store.id, sku: `${testId}-${store.slug}-${n}`, name: `قميص ${n}` },
            ...{ priceIqd: 1000 * n, stockQuantity: 5, isActive: true },
            createdAt: new Date(Date.now() - (count - n) * 60_000),
            ...more[n],
          },
        })
      ).id
    );
  return ids;
}

try {
  const a = await makeStore("a", "077");
  const b = await makeStore("b", "075");
  const shirts = await prisma.productCategory.create({
    data: { storeId: a.id, name: "قمصان", normalizedName: "قمصان" },
  });
  const inShirts = { categoryId: shirts.id };
  const ids = await stock(a, 14, { 2: inShirts, 5: inShirts, 9: inShirts });
  const [foreign] = await stock(b, 1);
  const newest = [...ids].reverse();
  const url = `/merchant/stores/${a.slug}/pinned-products`;
  const pin = (productIds, token = a.token) =>
    request(url, { method: "PUT", token, body: { productIds } });
  const shown = async (query = "") => {
    const { status, payload } = await request(`/store/${a.slug}/products?limit=24${query}`);
    assert.equal(status, 200, JSON.stringify(payload));
    return payload.products.map((product) => product.id);
  };
  assert.deepEqual(await shown(), newest, "none pinned: the newest first");

  // ── 1. ───────────────────────────────────────────────────────────────────
  const chosen = [ids[4], ids[0], ids[1]];
  const saved = await pin(chosen);
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.deepEqual(
    saved.payload.products.map((product) => product.id),
    chosen
  );
  assert.equal((await pin([...chosen, foreign])).status, 422, "another store's");
  assert.equal((await pin(ids.slice(0, 11))).status, 422, "an eleventh");
  assert.equal((await pin([ids[0], ids[0]])).status, 422, "one twice");
  assert.equal((await pin([], b.token)).status, 403, "another merchant");
  const kept = await request(url, { token: a.token });
  assert.deepEqual(
    kept.payload.products.map((product) => product.id),
    chosen,
    "what was refused changed nothing"
  );

  // ── 2. ───────────────────────────────────────────────────────────────────
  const inOrder = [...chosen, ...newest.filter((id) => !chosen.includes(id))];
  assert.deepEqual(await shown(), inOrder);
  for (const size of [2, 3, 5]) {
    const walked = [];
    let cursor = "";
    do {
      const { payload } = await request(`/store/${a.slug}/products?limit=${size}${cursor}`);
      walked.push(...payload.products.map((product) => product.id));
      cursor = payload.nextCursor ? `&cursor=${encodeURIComponent(payload.nextCursor)}` : "";
    } while (cursor);
    assert.deepEqual(walked, inOrder, `walked ${size} at a time`);
  }
  assert.deepEqual(await shown(`&categoryId=${shirts.id}`), [ids[4], ids[1], ids[8]]);

  // ── 3. ───────────────────────────────────────────────────────────────────
  assert.deepEqual(await shown("&sort=newest"), newest);
  assert.deepEqual(await shown("&sort=pinned"), chosen);
  assert.deepEqual(await shown("&sort=best_selling"), []);
  const found = await shown(`&q=${encodeURIComponent("قميص 14")}`);
  assert.equal(found[0], ids[13], "a search answers what was typed");

  // ── 4. ───────────────────────────────────────────────────────────────────
  await prisma.product.update({ where: { id: ids[4] }, data: { isActive: false } });
  assert.ok(!(await shown()).includes(ids[4]));
  assert.equal((await shown())[0], ids[0]);
  await prisma.product.update({ where: { id: ids[4] }, data: { isActive: true } });
  assert.equal((await shown())[0], ids[4], "back in its place");
  const gone = await request(`/merchant/stores/${a.slug}/catalog/products/${ids[0]}`, {
    ...{ method: "DELETE", token: a.token },
  });
  assert.ok(gone.status < 300, JSON.stringify(gone.payload));
  assert.deepEqual((await shown("&sort=pinned")).slice(0, 2), [ids[4], ids[1]]);
  assert.equal((await pin([ids[1]])).payload.products.length, 1);
  const inTheBin = await prisma.product.findUnique({ where: { id: ids[0] } });
  assert.equal(inTheBin.pinPosition, null, "restored later, it is not pinned again");

  // ── 5. ───────────────────────────────────────────────────────────────────
  const keys = (stored) => resolveHomeSections(stored).map((section) => section.key);
  assert.deepEqual(keys([]).slice(0, 2), ["banners", "pinned"]);
  const before = [
    { key: "banners", enabled: true },
    { key: "newest", enabled: true },
  ];
  assert.deepEqual(keys(before).slice(0, 3), ["banners", "pinned", "newest"]);
  assert.equal(keys(before.slice(1))[0], "pinned");
  const last = [...before, { key: "pinned", enabled: false }];
  assert.deepEqual(keys(last).slice(0, 3), ["banners", "newest", "pinned"], "his own place for it");
  console.log(JSON.stringify({ suite: "pinned-products", ok: true }));
} finally {
  await prisma.$disconnect();
  server.close();
}
