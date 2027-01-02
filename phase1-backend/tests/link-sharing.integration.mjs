/**
 * ق-507 — a link that is shared shows its picture, and a search engine finds the products.
 *
 *   1. A product's page names its FIRST picture, by an address that answers with a JPEG small
 *      enough for WhatsApp, and with its price and its store's name.
 *   2. A store's page names its logo the same way; with no logo it names no picture.
 *   3. robots.txt lets a crawler reach that picture and what the store's page is drawn from, and
 *      nothing else of the API; a store kept out of search has no picture in search either.
 *   4. /sitemap.xml names each store's own sitemap and the platform's pages.
 *
 * Run: pnpm link-sharing:test
 */
import assert from "node:assert/strict";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { merchantWithStore } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `shr${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const moto = await startMotoBucket(5219, `codiq-${runId}`);
const { web, base } = startWebServer({ port: 3399, dbUrl });

/** One flat colour, so the picture that arrives says which one it is. */
const picture = (color, width, height) =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .webp()
    .toBuffer();
const text = async (path) => (await fetch(`${base}${path}`)).text();
const meta = (page, name) =>
  [...page.matchAll(/<meta\s+(?:property|name)="([^"]*)"\s+content="([^"]*)"/g)].find(
    ([, named]) => named === name
  )?.[2];

/** Google's rule: the longest matching line decides, and «Allow» wins a tie. */
function crawlable(robots, path) {
  const rules = [...robots.matchAll(/^(Allow|Disallow): (\S+)$/gm)]
    .filter(([, , prefix]) => path.startsWith(prefix))
    .sort((a, b) => b[2].length - a[2].length || a[1].localeCompare(b[1]));
  return rules[0]?.[1] !== "Disallow";
}

async function opensAsPicture(address) {
  const answer = await fetch(address);
  assert.equal(answer.status, 200, address);
  assert.equal(answer.headers.get("content-type"), "image/jpeg");
  const bytes = Buffer.from(await answer.arrayBuffer());
  assert.ok(bytes.length < 300_000, `WhatsApp shows a small file: ${bytes.length}`);
  const { width, height, format } = await sharp(bytes).metadata();
  assert.equal(format, "jpeg");
  assert.ok(width >= 300 && width / height <= 4, `${width}×${height}`);
  const { data } = await sharp(bytes)
    .extract({ left: width / 2, top: height / 2, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { answer, middle: data[0] > 200 ? "red" : data[2] > 200 ? "blue" : "other" };
}

try {
  await waitUntilUp(`${base}/api/health`);
  const { store } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const inStore = { storeId: store.id };
  await prisma.store.update({
    where: { id: store.id },
    data: { name: "متجر المشاركة", searchIndexingEnabled: true },
  });
  const product = await prisma.product.create({
    data: { ...inStore, sku: "SH-1", name: "كوب خزف", priceIqd: 9000, stockQuantity: 9 },
  });
  const put = async (key, body) =>
    moto.s3.send(new PutObjectCommand({ Bucket: moto.bucket, Key: key, Body: body }));
  // The second picture is saved first: the merchant's order decides, not the table's.
  for (const [color, sortOrder] of [
    ["blue", 1],
    ["red", 0],
  ]) {
    const objectKey = `${runId}-${color}.webp`;
    await put(objectKey, await picture(color, 1600, 900));
    await prisma.productImage.create({
      data: {
        ...inStore,
        productId: product.id,
        objectKey,
        contentType: "image/webp",
        byteSize: 1,
        sortOrder,
      },
    });
  }

  // ── 1. a product's link ──────────────────────────────────────────────────
  const productPath = `/store/${runId}/products/${product.id}`;
  const page = await text(productPath);
  const shared = meta(page, "og:image");
  const { answer, middle } = await opensAsPicture(shared);
  assert.equal(middle, "red", "the merchant's first picture");
  assert.match(answer.headers.get("cache-control"), /immutable/);
  assert.match(meta(page, "og:title"), /كوب خزف — متجر المشاركة/);
  assert.match(meta(page, "og:description"), /^9,000 د\.ع/);
  assert.equal(meta(page, "og:site_name"), "متجر المشاركة");
  assert.ok(page.includes(`"image":["${shared}"]`), "a search engine is given the same picture");

  // ── 2. a store's link ────────────────────────────────────────────────────
  assert.equal(meta(await text(`/store/${runId}`), "og:image"), undefined, "no logo, no picture");
  const logoObjectKey = `${runId}-logo.webp`;
  await put(logoObjectKey, await picture("blue", 120, 40));
  await prisma.store.update({
    where: { id: store.id },
    data: { logoObjectKey, logoContentType: "image/webp", logoByteSize: 1 },
  });
  const logo = meta(await text(`/store/${runId}`), "og:image");
  assert.equal((await opensAsPicture(logo)).middle, "blue");

  // ── 3. what a crawler may open ───────────────────────────────────────────
  const robots = await text("/robots.txt");
  const pathOf = (address) => new URL(address).pathname;
  for (const path of [pathOf(shared), pathOf(logo), `/api/store/${runId}/public-config`])
    assert.ok(crawlable(robots, path), `a crawler may open ${path}`);
  for (const path of ["/api/merchant/stores", "/api/platform/merchants", "/api/auth/sessions"])
    assert.ok(!crawlable(robots, path), `a crawler may not open ${path}`);
  assert.equal(answer.headers.get("x-robots-tag"), null, "the picture may be in search");
  const data = await fetch(`${base}/api/store/${runId}/public-config`);
  assert.equal(data.headers.get("x-robots-tag"), "noindex", "data is not a page of the search");

  // ── 4. the sitemaps ──────────────────────────────────────────────────────
  const index = await text("/sitemap.xml");
  assert.match(index, /<sitemapindex /);
  const named = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
  assert.ok(named.includes(`${base}/store/${runId}/sitemap.xml`));
  assert.ok((await text(`/store/${runId}/sitemap.xml`)).includes(`${base}${productPath}<`));
  assert.ok(named.includes(`${base}/sitemap-pages.xml`));
  assert.ok((await text("/sitemap-pages.xml")).includes(`<loc>${base}/</loc>`));

  // ── a store its merchant keeps out of search ─────────────────────────────
  await prisma.store.update({ where: { id: store.id }, data: { searchIndexingEnabled: false } });
  assert.ok(!(await text("/sitemap.xml")).includes(`/${runId}/`));
  const hidden = await opensAsPicture(meta(await text(productPath), "og:image"));
  assert.equal(hidden.answer.headers.get("x-robots-tag"), "noindex", "shared, and not in search");
  await prisma.product.update({ where: { id: product.id }, data: { isActive: false } });
  assert.equal((await fetch(shared)).status, 404, "a draft's picture is not handed out");

  console.log(JSON.stringify({ suite: "link-sharing", status: "passed" }));
} finally {
  await killTree(web);
  await moto.stop();
  await prisma.$disconnect();
}
