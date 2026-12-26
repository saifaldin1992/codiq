/**
 * ق-531 — what a product says about itself, and the lists kept for the next one.
 *
 *   1. A category called by its trade opens its own boxes; a branch takes the kind of the one
 *      above it; an unknown name gets the general boxes.
 *   2. Specs written once with the product are on its page in the store and in the market, in
 *      their order; sent again without them they stay, and an empty list clears them.
 *   3. The title and description for a search engine are in the page's head to the letter; left
 *      empty the head has the product's own name and description. One too long is refused.
 *   4. A copy of the product keeps its specs, and not its title for a search engine.
 *   5. A saved list is read by the store, changed under the same name, and deleted; a product made
 *      from it before does not move. Another store neither sees nor deletes it, and an empty list
 *      is refused.
 *
 * Run: pnpm product-words:test
 */
import assert from "node:assert/strict";
import { kindOfNames } from "../../shared/merchant/spec-kinds.ts";
import { storefrontSeoFor } from "../src/services/storefront-seo.service.ts";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `words-${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-words-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

try {
  // 1.
  const kind = (...names) => kindOfNames(names).key;
  assert.equal(kind("الهواتف"), "phones");
  assert.equal(kind("إكسسوارات", "هواتف"), "watches", "the nearest name is the one read");
  assert.equal(kind("سامسونج", "موبايلات"), "phones");
  assert.equal(kind("عطور نسائية"), "perfumes");
  assert.equal(kind("ملابس أطفال"), "clothes");
  assert.equal(kind("أحذية رجالية"), "shoes");
  assert.equal(kind("وصل حديثاً"), "general");
  assert.equal(kind(), "general");

  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const send = (store, method, path, body) =>
    request(`/merchant/stores/${store.slug}/catalog${path}`, { method, token: store.token, body });
  const ok = async (status, answer) => {
    const got = await answer;
    assert.equal(got.status, status, JSON.stringify(got.payload));
    return got.payload;
  };
  const specs = [
    { name: "الذاكرة", value: "٢٥٦ غيغابايت" },
    { name: "الشاشة", value: "٦٫٧ بوصة" },
  ];

  // 2.
  const phone = { name: "هاتف نور", description: "هاتف خفيف.", priceIqd: 465000, isActive: true };
  const made = (await ok(201, send(a, "POST", "/products", { ...phone, specs }))).product;
  assert.deepEqual(made.specs, specs);
  const inStore = async () =>
    (await ok(200, request(`/store/${a.slug}/products/${made.id}`))).product;
  assert.deepEqual((await inStore()).specs, specs);
  const market = await prisma.product.findUnique({ where: { id: made.id } });
  assert.deepEqual(market.specs, specs, "the market reads the same column");
  await ok(200, send(a, "PATCH", `/products/${made.id}`, { name: "هاتف نور ١٢" }));
  assert.deepEqual((await inStore()).specs, specs);

  // 3.
  const head = () => storefrontSeoFor(`/store/${a.slug}/products/${made.id}`, "https://codiq.test");
  const own = await head();
  assert.ok(own.title.startsWith("هاتف نور ١٢ — "), own.title);
  assert.ok(own.description.endsWith("هاتف خفيف."), own.description);
  const seo = { seoTitle: "هاتف نور ١٢ أصلي بضمان سنة", seoDescription: "توصيل إلى كل المحافظات." };
  await ok(200, send(a, "PATCH", `/products/${made.id}`, seo));
  const written = await head();
  assert.deepEqual([written.title, written.description], [seo.seoTitle, seo.seoDescription]);
  assert.equal((await inStore()).seoTitle, seo.seoTitle, "the open tab keeps the same title");
  const long = await send(a, "PATCH", `/products/${made.id}`, { seoTitle: "ط".repeat(71) });
  assert.equal(long.status, 422, JSON.stringify(long.payload));

  // 4.
  const copy = (await ok(201, send(a, "POST", `/products/${made.id}/duplicate`))).product;
  assert.deepEqual([copy.specs, copy.seoTitle], [specs, null]);
  await ok(200, send(a, "PATCH", `/products/${made.id}`, { seoTitle: "", specs: [] }));
  assert.equal((await head()).title, own.title);
  assert.deepEqual((await inStore()).specs, []);

  // 5.
  const list = {
    name: "ملابس نسائية",
    sizes: ["S", "M"],
    colours: [{ name: "أسود", swatch: "#16181f" }],
  };
  const kept = (await ok(200, send(a, "PUT", "/option-lists", list))).list;
  const combinations = kept.sizes.map((size) => ({
    size,
    colour: "أسود",
    swatch: "#16181f",
    priceIqd: 1000,
  }));
  await ok(200, send(a, "PUT", `/products/${copy.id}/options`, { combinations }));
  const options = () =>
    prisma.productVariant.findMany({ where: { productId: copy.id }, orderBy: { position: "asc" } });
  const before = await options();
  const changed = { ...list, sizes: ["٣٨"], colours: [] };
  assert.equal((await ok(200, send(a, "PUT", "/option-lists", changed))).list.id, kept.id);
  const { lists } = await ok(200, send(a, "GET", "/option-lists"));
  assert.deepEqual(lists, [{ id: kept.id, ...changed }]);
  assert.deepEqual(await options(), before, "a list changed later touches no product");
  assert.deepEqual((await ok(200, send(b, "GET", "/option-lists"))).lists, []);
  assert.equal((await send(b, "DELETE", `/option-lists/${kept.id}`)).status, 404);
  const empty = await send(a, "PUT", "/option-lists", { name: "فارغة", sizes: [], colours: [] });
  assert.equal(empty.status, 422, JSON.stringify(empty.payload));
  await ok(204, send(a, "DELETE", `/option-lists/${kept.id}`));
  assert.deepEqual((await ok(200, send(a, "GET", "/option-lists"))).lists, []);
  console.log(JSON.stringify({ suite: "product-words", ok: true }));
} finally {
  server.close();
  await prisma.$disconnect();
}
