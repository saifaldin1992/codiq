/**
 * ق-478 — a product on the merchant's phone, from an empty form to its pictures in order.
 *
 *   1. No price, no product: «احفظ وانشر» sends nothing.
 *   2. The pictures did not go up: what was typed stays, the reason shows, and the same button
 *      finishes the same product — published, with the code the store wrote for it.
 *   3. On the published product a picture is removed, another added, and the order changed; the
 *      shop's page opens on the new first picture.
 *   4. The edit form: an empty price is named; with the network cut the typed name stays and the
 *      reason shows; then it saves.
 *
 * Run: pnpm product-form:browser
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `form${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const bucket = await startMotoBucket(4618, `codiq-${runId}`);
const { web, base } = startWebServer({ port: 3369, dbUrl });
const SHOTS = process.env.SHOTS;

/** A plain square of one colour, so a picture can be told from another by eye. */
const picture = async (name, r, g, b) => ({
  name: `${name}.png`,
  mimeType: "image/png",
  buffer: await sharp({ create: { width: 600, height: 600, channels: 3, background: { r, g, b } } })
    .png()
    .toBuffer(),
});

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const shot = (name) =>
    SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null;
  const products = () =>
    prisma.product.findMany({
      where: { storeId: store.id },
      include: { images: { orderBy: { sortOrder: "asc" } } },
    });
  const choose = (files) => page.getByTestId("product-pictures-input").setInputFiles(files);
  const [red, green, blue] = await Promise.all([
    picture("red", 200, 40, 40),
    picture("green", 40, 160, 80),
    picture("blue", 40, 80, 200),
  ]);

  // ── 1. no price ──────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products/add`);
  const publish = page.getByTestId("product-save-publish");
  await page.getByLabel("اسم المنتج").fill("مصباح القراءة");
  await publish.click();
  const price = page.getByLabel("السعر بالدينار العراقي");
  assert.equal(await price.evaluate((box) => box.validity.valueMissing), true);
  assert.equal((await products()).length, 0);

  // ── 2. the pictures fail, then the same button finishes ──────────────────
  await price.fill("18000");
  await page.getByLabel("كمية المخزون").fill("6");
  await choose([red]);
  await choose([green]);
  await page.getByTestId("chosen-image").nth(1).waitFor();
  await page.getByText("حتى ١٥ ميغابايت للصورة").waitFor();
  await shot("product-add");
  await page.route("**/images", (route) => route.abort());
  await publish.click();
  await page.getByTestId("product-form-failure").getByText("حُفظ المنتج مسودّةً").waitFor();
  assert.equal(await page.getByLabel("اسم المنتج").inputValue(), "مصباح القراءة");
  assert.equal(await page.getByTestId("chosen-image").count(), 2);
  assert.equal((await products())[0].isActive, false, "no shopper meets it without its pictures");
  await shot("product-add-failed");
  await page.unroute("**/images");
  await publish.click();
  await page.getByText("نُشر المنتج، وهو ظاهر للزبائن الآن.").waitFor();
  assert.equal(await page.getByLabel("اسم المنتج").inputValue(), "", "ready for the next one");
  const [saved, ...others] = await products();
  assert.equal(others.length, 0, "two presses, one product");
  assert.deepEqual([saved.sku, saved.isActive, saved.images.length], ["P-1001", true, 2]);

  // ── 3. its pictures, now that it is published ────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products`);
  await page.getByTestId("product-edit-P-1001").click();
  const tiles = page.getByTestId("product-picture");
  const shown = () => tiles.evaluateAll((all) => all.map((tile) => tile.dataset.image));
  const inDatabase = async () => (await products())[0].images.map((image) => image.id);
  await tiles.nth(1).waitFor();
  const [first, second] = await shown();
  await page.getByRole("button", { name: "احذف الصورة ١" }).click();
  await page.getByRole("button", { name: "حذف", exact: true }).click();
  await page.getByText("حُذفت الصورة.").waitFor();
  assert.deepEqual(await shown(), [second]);
  await choose([blue]);
  await page.getByTestId("product-pictures-upload").click();
  await page.getByText("أُضيفت الصور.").waitFor();
  const added = (await shown())[1];
  await page.getByRole("button", { name: "قدّم الصورة ٢" }).click();
  await page.getByText("حُفظ ترتيب الصور.").waitFor();
  assert.deepEqual(await shown(), [added, second]);
  assert.deepEqual(await inDatabase(), [added, second]);
  assert.ok(![added, second].includes(first));
  await page.getByTestId("product-pictures").scrollIntoViewIfNeeded();
  await shot("product-pictures");
  const shop = await browser.newPage();
  await shop.goto(`${base}/store/${runId}/products/${saved.id}`);
  await shop.locator(`img[src*="${added}"]`).first().waitFor();
  await shop.close();

  // ── 4. the edit form keeps what is typed ─────────────────────────────────
  const failure = page.getByTestId("product-edit-failure");
  const save = page.getByRole("button", { name: "حفظ", exact: true }).first();
  const editPrice = page.getByLabel("السعر", { exact: true });
  await editPrice.fill("");
  await save.click();
  await failure.getByText("«السعر»").waitFor();
  await editPrice.fill("19000");
  await page.getByLabel("الاسم", { exact: true }).fill("مصباح جديد");
  await page.route(`**/catalog/products/${saved.id}`, (route) => route.abort());
  await save.click();
  await failure.filter({ hasNotText: "«السعر»" }).waitFor();
  assert.equal(await page.getByLabel("الاسم", { exact: true }).inputValue(), "مصباح جديد");
  await shot("product-edit-failed");
  assert.equal((await products())[0].priceIqd, 18000);
  await page.unroute(`**/catalog/products/${saved.id}`);
  await save.click();
  await page.getByText("تم تحديث المنتج.").waitFor();
  const [last] = await products();
  assert.deepEqual([last.name, last.priceIqd], ["مصباح جديد", 19000]);

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "product-form browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  bucket.stop();
  await prisma.$disconnect();
}
