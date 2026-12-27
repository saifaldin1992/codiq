/**
 * Ideas study ك-3 (the market's half) — the brands the platform keeps, and a brand's page.
 *
 *   1. The owner adds a brand with an address and a logo; a name is one brand whatever its case
 *      or the spaces around it, and a merchant cannot add one.
 *   2. The logo is served from the market, and a new upload removes the old file from the bucket.
 *   3. A store's brand named like a platform brand is SUGGESTED for linking; the merchant links
 *      it (another store's brand, or a brand the platform does not have, is refused).
 *   4. The market's product list narrowed to the brand gathers the linked stores' products and
 *      nothing else; the brand's page counts its stores; the product page names the brand.
 *   5. Unlinking takes a store's products off the brand's page; deleting the platform brand
 *      unlinks every store and keeps their products under their own brand.
 *
 * Run: pnpm platform-brands:test
 */
import assert from "node:assert/strict";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { platformOwnerToken, uploadPng } from "./helpers/platform-owner.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `pb${Date.now().toString(36)}`;
const moto = await startMotoBucket(4603, `codiq-${testId}`);
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const api = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "platform-brands-test-secret-only-not-for-production"
);
const { prisma, server, base, request } = api;

const inBucket = (key) =>
  moto.s3.send(new HeadObjectCommand({ Bucket: moto.bucket, Key: key })).then(
    () => true,
    () => false
  );

const created = [];
const slug = `${testId}-samsung`;
const brandName = `Samsung ${testId}`;
try {
  const stamp = String(Date.now()).slice(-7);
  const stores = [];
  for (const tag of ["a", "b"]) {
    const store = await merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96478${tag === "a" ? 1 : 2}${stamp}`,
      password: "PlatformBrands!2026",
    });
    created.push(store.id);
    stores.push(store);
  }
  const [storeA, storeB] = stores;
  await prisma.store.updateMany({
    where: { id: { in: created } },
    data: { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() },
  });
  const owner = await platformOwnerToken(request, testId);

  // ---------- 1. the owner adds the brand ----------
  const added = await request("/platform/brands", {
    method: "POST",
    token: owner,
    body: { name: brandName, slug },
  });
  assert.equal(added.status, 201, JSON.stringify(added.payload));
  const platformBrand = added.payload.brand;
  assert.equal(platformBrand.logoUrl, null);
  const twin = await request("/platform/brands", {
    method: "POST",
    token: owner,
    body: { name: `  ${brandName.toUpperCase()} `, slug: `${slug}-2` },
  });
  assert.equal(twin.status, 409, "the same name in other letters is the same brand");
  const badSlug = await request("/platform/brands", {
    method: "POST",
    token: owner,
    body: { name: `Other ${testId}`, slug: "has space" },
  });
  assert.equal(badSlug.status, 422);
  const doubleHyphen = await request("/platform/brands", {
    method: "POST",
    token: owner,
    body: { name: `Other ${testId}`, slug: "a--b" },
  });
  assert.equal(doubleHyphen.status, 422, "single hyphens between letters only");
  const byMerchant = await request("/platform/brands", {
    method: "POST",
    token: storeA.token,
    body: { name: `Merchant ${testId}`, slug: `${slug}-m` },
  });
  assert.ok([401, 403].includes(byMerchant.status), `a merchant cannot: ${byMerchant.status}`);

  // ---------- 2. the logo ----------
  const logoPath = `/platform/brands/${platformBrand.id}/logo`;
  const first = await uploadPng(api, logoPath, owner);
  assert.equal(first.status, 200, JSON.stringify(first.payload));
  const firstKey = (
    await prisma.platformBrand.findUniqueOrThrow({ where: { id: platformBrand.id } })
  ).logoObjectKey;
  const logo = await fetch(`${base}${first.payload.brand.logoUrl.replace(/^\/api/, "")}`);
  assert.equal(logo.status, 200);
  assert.equal(logo.headers.get("content-type"), "image/png");
  const second = await uploadPng(api, logoPath, owner);
  assert.notEqual(second.payload.brand.logoUrl, first.payload.brand.logoUrl, "a new address");
  assert.equal(await inBucket(firstKey), false, "the old logo left the bucket");

  // ---------- 3. suggested, then linked ----------
  const brandsOf = (store) =>
    request(`/merchant/stores/${store.slug}/brands`, { token: store.token });
  const ownA = (
    await request(`/merchant/stores/${storeA.slug}/brands`, {
      method: "POST",
      token: storeA.token,
      body: { name: brandName.toLowerCase() },
    })
  ).payload.brand;
  const ownB = (
    await request(`/merchant/stores/${storeB.slug}/brands`, {
      method: "POST",
      token: storeB.token,
      body: { name: "علامتي" },
    })
  ).payload.brand;
  const listedA = (await brandsOf(storeA)).payload.brands.find((row) => row.id === ownA.id);
  assert.equal(listedA.platformBrand, null);
  assert.equal(listedA.suggestion?.slug, slug, "named alike: suggested");
  const listedB = (await brandsOf(storeB)).payload.brands.find((row) => row.id === ownB.id);
  assert.equal(listedB.suggestion, null, "a different name: nothing suggested");
  const search = await request(
    `/merchant/stores/${storeB.slug}/platform-brands?q=${encodeURIComponent(testId)}`,
    { token: storeB.token }
  );
  assert.equal(search.status, 200);
  assert.deepEqual(
    search.payload.brands.map((row) => row.slug),
    [slug]
  );
  // ق-455: the brand is found from an Arabic or a Kurdish keyboard, however its name was typed.
  const kurdish = await request("/platform/brands", {
    method: "POST",
    token: owner,
    body: { name: `کۆلێکشن کاوە ${testId}`, slug: `${slug}-ku` },
  });
  assert.equal(kurdish.status, 201, JSON.stringify(kurdish.payload));
  const foundBy = async (q) =>
    (
      await request(`/merchant/stores/${storeB.slug}/platform-brands?q=${encodeURIComponent(q)}`, {
        token: storeB.token,
      })
    ).payload.brands.some((row) => row.id === kurdish.payload.brand.id);
  assert.ok(await foundBy("کاوە"), "as it is written");
  assert.ok(await foundBy(`كاوه ${testId.toUpperCase()}`), "…and from an Arabic keyboard");
  assert.ok(!(await foundBy("ـ")), "a word of no letters finds nothing");
  const link = (store, brandId, platformBrandId) =>
    request(`/merchant/stores/${store.slug}/brands/${brandId}/platform-brand`, {
      method: "PUT",
      token: store.token,
      body: { platformBrandId },
    });
  assert.equal((await link(storeA, ownA.id, platformBrand.id)).status, 200);
  assert.equal((await link(storeB, ownB.id, platformBrand.id)).status, 200);
  assert.equal((await link(storeB, ownA.id, platformBrand.id)).status, 404, "another store's");
  const unknown = await link(storeA, ownA.id, "00000000-0000-4000-8000-000000000000");
  assert.equal(unknown.status, 422);
  const linkedA = (await brandsOf(storeA)).payload.brands.find((row) => row.id === ownA.id);
  assert.equal(linkedA.platformBrand?.slug, slug);
  assert.equal(linkedA.suggestion, null, "linked: no suggestion");

  // ---------- 4. the brand's page in the market ----------
  const product = (store, label, brandId) =>
    prisma.product.create({
      data: {
        storeId: store.id,
        images: pictureIn(store.id),
        sku: `${testId}-${label}`,
        name: `منتج ${label} ${testId}`,
        priceIqd: 10000,
        stockQuantity: 5,
        brandId,
      },
    });
  const phoneA = await product(storeA, "a1", ownA.id);
  const phoneB = await product(storeB, "b1", ownB.id);
  const plain = await product(storeA, "a2", null);
  const onPage = async () =>
    (await request(`/market/products?brand=${slug}&limit=60`)).payload.products
      .map((row) => row.id)
      .sort();
  assert.deepEqual(await onPage(), [phoneA.id, phoneB.id].sort());
  assert.ok(!(await onPage()).includes(plain.id), "a product without the brand stays off");
  const page = await request(`/market/brands/${slug}`);
  assert.equal(page.status, 200);
  assert.equal(page.payload.brand.name, brandName);
  assert.equal(page.payload.brand.storeCount, 2);
  assert.ok(page.payload.brand.logoUrl);
  const detail = await request(`/market/products/${phoneB.id}`);
  assert.deepEqual(detail.payload.product.brand, { slug, name: brandName });
  const plainDetail = await request(`/market/products/${plain.id}`);
  assert.equal(plainDetail.payload.product.brand, null);

  // ---------- 5. unlink, then delete ----------
  assert.equal((await link(storeA, ownA.id, null)).status, 200);
  assert.deepEqual(await onPage(), [phoneB.id]);
  const secondKey = (
    await prisma.platformBrand.findUniqueOrThrow({ where: { id: platformBrand.id } })
  ).logoObjectKey;
  const removed = await request(`/platform/brands/${platformBrand.id}`, {
    method: "DELETE",
    token: owner,
  });
  assert.equal(removed.status, 204);
  assert.equal(await inBucket(secondKey), false, "its logo left the bucket");
  const kept = await prisma.storeBrand.findUniqueOrThrow({ where: { id: ownB.id } });
  assert.equal(kept.platformBrandId, null, "the store's brand is unlinked");
  assert.equal(
    (await prisma.product.findUniqueOrThrow({ where: { id: phoneB.id } })).brandId,
    ownB.id,
    "and its product keeps the store's brand"
  );
  assert.equal((await request(`/market/brands/${slug}`)).status, 404);

  console.log(JSON.stringify({ suite: "platform-brands", status: "passed" }));
} finally {
  const mine = { slug: { startsWith: testId } };
  await prisma.platformBrand.deleteMany({ where: mine }).catch(() => {});
  // out of the market again, so a shared database's home page does not show the two stores
  const unlisted = { marketStatus: "unlisted", marketStatusAt: new Date() };
  await prisma.store.updateMany({ where: mine, data: unlisted }).catch(() => {});
  server.close();
  moto.stop();
  await prisma.$disconnect();
}
