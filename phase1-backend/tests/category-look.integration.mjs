/**
 * ق-535 — the store's categories: their order, which are hidden, and their pictures.
 *
 *   1. The order the merchant arranges is the order of the store, branches included; a new
 *      category goes last. Before he arranges them, they stand by name.
 *   2. A hidden category leaves the store's menu with its branches, and its page has nothing in it.
 *      Its products stay in the list of all products and in the search, without its name.
 *   3. A picture is kept no wider than a card, counts in the plan's room, is replaced and taken
 *      away; a file that is no picture is refused.
 *   4. Another store's categories do not move, and an employee without categories is refused.
 *   5. The store's copy carries the order, the hiding and the picture.
 *
 * Run: pnpm category-look:test
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { firstDayStores } from "./helpers/first-day-store.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { hireInRole } from "./helpers/order-staff.mjs";

const testId = `catlook-${Date.now().toString(36)}`;
const moto = await startMotoBucket(5237, `codiq-${testId}`);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "category-look-test-secret-only-not-for-production"
);
const { signUp } = firstDayStores({ prisma, base, request, testId });

try {
  const a = await signUp("a", 1);
  const b = await signUp("b", 2);
  const ask = (method, path, body, who = a) =>
    request(`/merchant/stores/${who.slug}${path}`, { method, token: who.token, body });
  const done = async (status, asked) => {
    const answer = await asked;
    assert.equal(answer.status, status, JSON.stringify(answer.payload));
    return answer.payload;
  };
  const shelf = async (name, parentCategoryId = null, who = a) =>
    (await done(201, ask("POST", "/catalog/categories", { name, parentCategoryId }, who))).category
      .id;
  const add = async (name, categoryId, who = a) => {
    const body = { name, priceIqd: 9000, isActive: true, stockQuantity: 5, categoryId };
    return (await done(201, ask("POST", "/catalog/products", body, who))).product;
  };
  const mine = async () => (await done(200, ask("GET", "/catalog/categories"))).categories;
  const shop = async (path) => done(200, request(`/store/${a.slug}${path}`));
  const names = (list) => list.map((one) => one.name);
  const menu = async () => names((await shop("/categories")).categories);

  // ── 1. ───────────────────────────────────────────────────────────────────
  const bags = await shelf("حقائب");
  const clothes = await shelf("ملابس");
  const shirts = await shelf("قمصان", clothes);
  const coats = await shelf("معاطف", clothes);
  const scents = await shelf("عطور");
  await add("حقيبة جلد", bags);
  const shirt = await add("قميص كتان", shirts);
  await add("معطف صوف", coats);
  await add("عطر ليالي", scents);
  assert.deepEqual(names(await mine()), await menu(), "by name in both");
  assert.equal((await mine())[0].name, "حقائب");
  const wanted = [scents, clothes, coats, shirts, bags];
  await done(204, ask("PUT", "/catalog/categories/order", { categoryIds: wanted }));
  const arranged = ["عطور", "ملابس", "معاطف", "قمصان", "حقائب"];
  assert.deepEqual(names(await mine()), arranged);
  assert.deepEqual(await menu(), arranged, "the store stands as the dashboard does");
  const shoes = await shelf("أحذية");
  await add("حذاء رياضي", shoes);
  assert.deepEqual(names(await mine()), [...arranged, "أحذية"], "a new one goes last");

  // ── 2. ───────────────────────────────────────────────────────────────────
  const hide = (id, hidden, who) => ask("PUT", `/catalog/categories/${id}/hidden`, { hidden }, who);
  await done(204, hide(clothes, true));
  assert.deepEqual(await menu(), ["عطور", "حقائب", "أحذية"], "its branches go with it");
  assert.equal((await mine()).find((one) => one.id === clothes).hidden, true);
  const listed = async (query) => names((await shop(`/products?${query}`)).products);
  assert.ok((await listed("")).includes("قميص كتان"), "its products stay in the store");
  assert.deepEqual(await listed(`q=${encodeURIComponent("كتان")}`), ["قميص كتان"]);
  assert.deepEqual(await listed(`categoryId=${clothes}`), []);
  assert.deepEqual(await listed(`categoryId=${shirts}`), [], "nor does a branch open");
  const page = (await shop(`/products/${shirt.id}`)).product;
  assert.equal(page.category, null, "the product's page does not name it");
  await done(204, hide(clothes, false));
  await done(204, hide(coats, true));
  assert.deepEqual(await listed(`categoryId=${clothes}`), ["قميص كتان"], "less the hidden branch");
  assert.equal((await shop(`/products/${shirt.id}`)).product.category.name, "قمصان");

  // ── 3. ───────────────────────────────────────────────────────────────────
  const photo = (width) =>
    sharp({ create: { width, height: width, channels: 3, background: "#c2417a" } })
      .jpeg()
      .toBuffer();
  const send = async (bytes, id = scents, who = a) => {
    const form = new FormData();
    form.set("image", new Blob([bytes], { type: "image/jpeg" }), "one.jpg");
    const url = `${base}/merchant/stores/${who.slug}/catalog/categories/${id}/picture`;
    const headers = { authorization: `Bearer ${who.token}` };
    const answer = await fetch(url, { method: "POST", headers, body: form });
    return { status: answer.status, payload: await answer.json() };
  };
  const row = (id) => prisma.productCategory.findUniqueOrThrow({ where: { id } });
  const { imageUrl } = await done(200, send(await photo(2000)));
  const seen = (await shop("/categories")).categories.find((one) => one.id === scents);
  assert.equal(seen.imageUrl, imageUrl);
  const drawn = await fetch(`${base}${imageUrl.replace(/^\/api/, "")}`);
  assert.equal(drawn.status, 200);
  assert.equal((await sharp(Buffer.from(await drawn.arrayBuffer())).metadata()).width, 800);
  assert.ok((await row(scents)).imageByteSize > 0, "it counts in the plan's room");
  const again = await done(200, send(await photo(300)));
  assert.notEqual(again.imageUrl, imageUrl, "a new picture has a new address");
  await done(422, send(Buffer.from("not a picture at all")));
  assert.ok((await row(scents)).imageObjectKey, "a refused file takes nothing away");
  await done(200, send(await photo(200), bags));
  await done(204, ask("DELETE", `/catalog/categories/${bags}/picture`));
  assert.equal((await row(bags)).imageObjectKey, null);

  // ── 4. ───────────────────────────────────────────────────────────────────
  const theirs = await shelf("ساعات", null, b);
  await done(204, ask("PUT", "/catalog/categories/order", { categoryIds: [theirs, bags] }));
  assert.equal((await row(theirs)).position, 0, "another store's stay where they were");
  await done(404, hide(theirs, true));
  await done(404, send(await photo(200), theirs));
  await done(204, ask("PUT", "/catalog/categories/order", { categoryIds: wanted }));
  const who = { slug: a.slug, token: a.token, testId, tag: "keeper", roleCode: "store_staff" };
  const keeper = await hireInRole(request, base, who);
  const overrides = [{ permissionCode: "catalog.categories.manage", effect: "deny" }];
  await done(200, ask("PUT", `/team/${keeper.id}/overrides`, { overrides }));
  const his = { slug: a.slug, token: keeper.token };
  await done(403, hide(bags, true, his));
  await done(403, ask("PUT", "/catalog/categories/order", { categoryIds: wanted }, his));
  await done(403, send(await photo(200), bags, his));

  // ── 5. ───────────────────────────────────────────────────────────────────
  const { exportCategoriesCsv, restoreCategories } =
    await import("../src/services/export/catalog-extras.ts");
  const sheet = await exportCategoriesCsv(a.id);
  assert.match(sheet.toString(), /معاطف,ملابس,3,true/);
  await restoreCategories(b.id, sheet, false);
  const back = await prisma.productCategory.findFirstOrThrow({
    where: { storeId: b.id, name: "معاطف" },
  });
  assert.deepEqual([back.position, back.hidden], [3, true]);
  const { exportImages } = await import("../src/services/export/images.ts");
  const files = new Map();
  await exportImages(a.id, { add: async (name, data) => void files.set(name, data) });
  assert.match(files.get("category-images.csv").toString(), /عطور,images\/category-1\.webp/);
  assert.ok(files.has("images/category-1.webp"));
  console.log(JSON.stringify({ suite: "category-look", ok: true }));
} finally {
  server.close();
  moto.stop();
  await prisma.$disconnect();
}
