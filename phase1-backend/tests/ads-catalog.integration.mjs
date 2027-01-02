/**
 * ق-569 — «ملف المنتجات للإعلانات»: a store's products as one file for Meta and TikTok.
 *
 *   1. It is closed until the platform's owner opens it, for one store or for all.
 *   2. The link is made once: asked for again it is the same, it needs the store's own key, and it is
 *      on the platform's address.
 *   3. A line says the price in dinars its page shows now, with the price before beside it while it is
 *      lowered; the store's own pages; whether it can be ordered; and one number under both names.
 *   4. A new price is in the very next reading. So is a product that sold out or was taken down.
 *   5. What has no picture, or needs a prescription, is counted for the merchant and is not in it.
 *   6. A store that takes no orders now has every product «out of stock», and its file still opens.
 *   7. A plan that does not open Meta and TikTok makes no link, and a link it had stops on the day
 *      his other features stop.
 *
 * Run: pnpm ads-catalog:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.test";
const testId = `adc${Date.now().toString(36)}`;
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { parseCsv } = await import("../src/services/csv.ts");
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "ads-catalog-test-secret-only-not-for-production"
);

const pathOf = (link) => new URL(link).pathname.replace(/^\/api/, "");
/** What Meta reads: the file's text, and its lines by the product's name. */
async function readFile(link) {
  const answer = await fetch(`${base}${pathOf(link)}`);
  const text = await answer.text();
  if (answer.status !== 200) return { status: answer.status };
  const [head, ...rows] = parseCsv(text);
  const lines = rows.map((row) => Object.fromEntries(head.map((name, at) => [name, row[at]])));
  return { status: 200, answer, head, byName: new Map(lines.map((line) => [line.title, line])) };
}

try {
  const owner = await platformOwnerToken(request, testId);
  const open = async (tag, phone) =>
    merchantWithOneStore(request, prisma, {
      ...{ testId, tag, phone, password: "AdsCatalog!2026" },
    });
  const digits = String(Date.now()).slice(-8);
  const mine = await open("a", `+96477${digits}`);
  const other = await open("b", `+96478${digits}`);
  const on = (store, path, method = "GET", body) =>
    request(`/merchant/stores/${store.slug}${path}`, { method, token: store.token, body });
  const catalog = (store, method) => on(store, "/marketing/ads-catalog", method);

  // ── 1. closed until it is opened ───────────────────────────────────────────
  for (const method of ["GET", "POST"]) {
    const refused = await catalog(mine, method);
    assert.equal(refused.status, 423, JSON.stringify(refused.payload));
    assert.equal(refused.payload.error.state, "COMING_SOON");
  }
  const forOne = await request("/platform/availability/overrides", {
    method: "POST",
    token: owner,
    body: {
      ...{ scope: "store", storeSlug: mine.slug, capabilityCode: "marketing.ads_catalog" },
      ...{ state: "AVAILABLE", reason: "تجربة الملف بالدينار" },
    },
  });
  assert.equal(forOne.status, 201, JSON.stringify(forOne.payload));
  assert.equal((await catalog(other, "POST")).status, 423, "opened for one store, not for another");

  // ── the shelf ──────────────────────────────────────────────────────────────
  const inStore = { storeId: mine.id };
  const add = async (name, priceIqd, { pictures = 1, stock = 5, ...rest } = {}) => {
    const product = await prisma.product.create({
      data: {
        ...inStore,
        ...{ sku: `${testId}-${name}`, name, priceIqd, stockQuantity: stock, ...rest },
      },
    });
    const images = [];
    for (let sortOrder = pictures - 1; sortOrder >= 0; sortOrder--)
      images[sortOrder] = await prisma.productImage.create({
        data: {
          ...inStore,
          ...{ productId: product.id, objectKey: `${product.id}-${sortOrder}`, sortOrder },
          ...{ contentType: "image/webp", byteSize: 1 },
        },
      });
    return { ...product, images };
  };
  const brand = await prisma.storeBrand.create({ data: { ...inStore, name: "نهر" } });
  const kinds = await prisma.productCategory.create({
    data: { ...inStore, name: "أكواب", normalizedName: "أكواب" },
  });
  const cup = await add("كوب خزف", 9000, {
    ...{ pictures: 6, brandId: brand.id, categoryId: kinds.id },
    description: 'كوب "كبير"،\nيسع نصف لتر, أزرق\u0007',
  });
  await add("صحن", 12500, { compareAtPriceIqd: 15000, condition: "used" });
  await add("ملعقة", 1000, { stock: 0 });
  await add("بلا صورة", 3000, { pictures: 0 });
  await add("دواء", 7000, { requiresPrescription: true });
  await add("مخفي", 4000, { isActive: false });

  // ── 2. the link ────────────────────────────────────────────────────────────
  const before = (await catalog(mine)).payload;
  assert.deepEqual(before, {
    ...{ link: null, products: 3, leftOut: { noPicture: 1, prescription: 1 } },
  });
  const [once, twice] = await Promise.all([catalog(mine, "POST"), catalog(mine, "POST")]);
  const { link } = once.payload;
  assert.equal(twice.payload.link, link, "pressed twice, it is one link");
  assert.equal((await catalog(mine)).payload.link, link);
  assert.match(link, /^https:\/\/codiq\.test\/api\/store\/.+\/ads-catalog\/[\w-]{24}\/products\.csv$/);
  const wrong = link.replace(/ads-catalog\/./, (start) => `${start.slice(0, -1)}!`);
  assert.equal((await readFile(wrong)).status, 404, "a key that is not the store's");
  assert.equal((await readFile(link.replace(mine.slug, other.slug))).status, 423);

  // ── 3. a line ──────────────────────────────────────────────────────────────
  const first = await readFile(link);
  assert.match(first.answer.headers.get("content-type"), /^text\/csv; charset=utf-8/);
  assert.equal(first.answer.headers.get("cache-control"), "no-store");
  assert.deepEqual([...first.byName.keys()].sort(), ["صحن", "كوب خزف", "ملعقة"].sort());
  const shop = `https://codiq.test/store/${mine.slug}`;
  const picture = (at) =>
    `https://codiq.test/api/store/${mine.slug}/products/${cup.id}/images/${cup.images[at].id}/share.jpg`;
  assert.deepEqual(first.byName.get("كوب خزف"), {
    ...{ id: cup.id, sku_id: cup.id, title: "كوب خزف" },
    description: 'كوب "كبير"، يسع نصف لتر, أزرق',
    ...{ availability: "in stock", condition: "new", price: "9000 IQD", sale_price: "" },
    link: `${shop}/products/${cup.id}`,
    image_link: picture(0),
    additional_image_link: [1, 2, 3, 4].map(picture).join(","),
    ...{ brand: "نهر", product_type: "أكواب" },
  });
  const plate = first.byName.get("صحن");
  assert.deepEqual([plate.price, plate.sale_price], ["15000 IQD", "12500 IQD"]);
  assert.equal(plate.condition, "used");
  assert.match(plate.description, /^صحن — /, "a product without words is described by its name");
  assert.ok(plate.brand, "both platforms ask for a brand: without one it is the store's name");
  assert.equal(first.byName.get("ملعقة").availability, "out of stock");

  // ── 4. the next reading ────────────────────────────────────────────────────
  const change = await on(mine, `/catalog/products/${cup.id}`, "PATCH", { priceIqd: 8250 });
  assert.equal(change.status, 200, JSON.stringify(change.payload));
  assert.equal((await readFile(link)).byName.get("كوب خزف").price, "8250 IQD");
  await prisma.product.update({ where: { id: plate.id }, data: { isActive: false } });
  assert.equal((await readFile(link)).byName.has("صحن"), false);

  // More than one page of products: each is there once.
  const many = Array.from({ length: 130 }, (_, n) => ({ n, name: `قطعة ${n}` }));
  await Promise.all(many.map(({ name, n }) => add(name, 1000 + n)));
  const whole = await readFile(link);
  assert.equal(whole.byName.size, 132);
  assert.equal(whole.byName.get("قطعة 129").price, "1129 IQD");

  // The store's own domain: the file is where it was, and its pages are the store's.
  await prisma.store.update({ where: { id: mine.id }, data: { customDomain: `${testId}.shop` } });
  assert.equal((await catalog(mine)).payload.link, link);
  assert.equal(
    (await readFile(link)).byName.get("كوب خزف").link,
    `https://${testId}.shop/store/${mine.slug}/products/${cup.id}`
  );

  // ── 6. a store that takes no orders now ────────────────────────────────────
  for (const closed of [{ status: "paused" }, { status: "maintenance" }]) {
    await prisma.store.update({ where: { id: mine.id }, data: closed });
    const { status, byName } = await readFile(link);
    assert.equal(status, 200, closed.status);
    const said = new Set([...byName.values()].map((line) => line.availability));
    assert.deepEqual([...said], ["out of stock"], closed.status);
  }
  await prisma.store.update({ where: { id: mine.id }, data: { status: "active" } });
  assert.equal((await readFile(link)).byName.get("كوب خزف").availability, "in stock");

  // ── 7. the plan ────────────────────────────────────────────────────────────
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: mine.id } });
  const { noDaysLeft } = await import("./helpers/plan-change.js");
  const limits = { max_stores: 5, social_pixels: 0 };
  const shut = await prisma.plan.create({
    data: {
      ...{ code: testId, name: "بلا بكسل", isListed: false },
      versions: { create: { version: 1, monthlyPriceIqd: 0, commissionBps: 0, limits } },
    },
    include: { versions: true },
  });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: shut.id, planVersionId: shut.versions[0].id },
  });
  await noDaysLeft(prisma, merchantId);
  const refused = await catalog(mine, "POST");
  assert.equal(refused.payload.error.code, "PLAN_FEATURE_LOCKED", JSON.stringify(refused.payload));
  for (const [days, status] of [
    [1, 200],
    [-1, 404],
  ]) {
    const day = new Date(Date.now() + days * 86_400_000).toISOString();
    await prisma.merchantSubscription.updateMany({
      where: { merchantId, status: "active" },
      data: { featuresStopping: { social_pixels: day } },
    });
    assert.equal((await readFile(link)).status, status, `its day is ${days} from now`);
  }

  console.log(JSON.stringify({ suite: "ads-catalog", status: "passed" }));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
