/**
 * ق-535 — the merchant arranges his categories from the phone, and the store follows.
 *
 *   1. The screen says it is loading, then what failed, before it says there are none.
 *   2. He drags a category by its handle; its branches go with it, and the store stands the same.
 *      The arrows do it too.
 *   3. He gives a category a picture: the store's front page shows it.
 *   4. A hidden category leaves the store's menu with its branches; its product is still found.
 *
 * Run: pnpm category-look:browser
 */
import assert from "node:assert/strict";
import sharp from "sharp";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `cats${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const moto = await startMotoBucket(5238, `codiq-${runId}`);
const { web, base } = startWebServer({ port: 3399, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const { shot } = handsOn(page);
  const shelf = (name, parentCategoryId) =>
    prisma.productCategory.create({
      data: { storeId: store.id, name, normalizedName: name, parentCategoryId },
    });
  const add = (name, category) =>
    prisma.product.create({
      data: {
        ...{ storeId: store.id, name, sku: name, categoryId: category.id },
        ...{ priceIqd: 9000, stockQuantity: 5, isActive: true, publishedAt: new Date() },
      },
    });

  // ── 1. ───────────────────────────────────────────────────────────────────
  const screen = `${base}/merchant/stores/${runId}/dashboard/products/categories`;
  const reading = "**/catalog/categories";
  await page.route(reading, (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto(screen);
  await page.getByRole("button", { name: "أعد المحاولة" }).waitFor();
  assert.equal(await page.getByText("لا توجد تصنيفات بعد.").count(), 0, "failed is not empty");
  await page.unroute(reading);
  const bags = await shelf("حقائب");
  const scents = await shelf("عطور");
  const clothes = await shelf("ملابس");
  const shirts = await shelf("قمصان", clothes.id);
  await add("حقيبة جلد", bags);
  await add("عطر ليالي", scents);
  await add("قميص كتان", shirts);
  await page.getByRole("button", { name: "أعد المحاولة" }).click();
  const row = (name) => page.getByTestId(`category-${name}`);
  await row("ملابس").waitFor();

  // ── 2. ───────────────────────────────────────────────────────────────────
  const standing = () =>
    page
      .locator("[data-category]")
      .evaluateAll((all) => all.map((one) => one.dataset.testid.replace("category-", "")));
  assert.deepEqual(await standing(), ["حقائب", "عطور", "ملابس", "قمصان"]);
  const said = page.getByText("حُفظ الترتيب.");
  await row("ملابس").scrollIntoViewIfNeeded();
  const from = await row("ملابس").getByRole("button", { name: "اسحب ملابس" }).boundingBox();
  const to = await row("حقائب").boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + to.height * 0.25, { steps: 12 });
  assert.deepEqual(await standing(), ["ملابس", "قمصان", "حقائب", "عطور"], "it moves under him");
  await shot("categories-dragging");
  await page.mouse.up();
  await said.waitFor();
  await page.reload();
  await row("ملابس").waitFor();
  assert.deepEqual(await standing(), ["ملابس", "قمصان", "حقائب", "عطور"], "and it is kept");
  await row("عطور").getByRole("button", { name: "قدّم عطور" }).click();
  await said.waitFor();
  assert.deepEqual(await standing(), ["ملابس", "قمصان", "عطور", "حقائب"]);
  assert.ok(await row("ملابس").getByRole("button", { name: "قدّم ملابس" }).isDisabled());

  // ── 3. ───────────────────────────────────────────────────────────────────
  const photo = { create: { width: 600, height: 600, channels: 3, background: "#c2417a" } };
  const buffer = await sharp(photo).png().toBuffer();
  await row("عطور")
    .getByLabel("صورة عطور", { exact: true })
    .setInputFiles({ name: "scent.png", mimeType: "image/png", buffer });
  await page.getByText("حُفظت الصورة.").waitFor();
  await row("عطور").locator("img").waitFor();
  const shop = await opened.browser.newPage({ viewport: { width: 1280, height: 900 } });
  const cards = shop.getByTestId("home-categories");
  await shop.goto(`${base}/store/${runId}`);
  await cards.getByRole("link", { name: "عطور" }).waitFor();
  const links = await cards.getByRole("listitem").getByRole("link").allInnerTexts();
  assert.deepEqual(
    links.map((text) => text.split("\n")[0]),
    ["ملابس", "عطور", "حقائب"],
    "the store stands as the dashboard does"
  );
  const drawn = cards.getByRole("link", { name: "عطور" }).locator("img");
  await drawn.scrollIntoViewIfNeeded();
  await shop.waitForFunction((img) => img.naturalWidth > 0, await drawn.elementHandle());
  await handsOn(shop).shot("categories-store");

  await row("عطور").getByRole("button", { name: "أزل صورة عطور" }).click();
  await page.getByTestId("confirm-cancel").click();
  await row("عطور").locator("img").waitFor();

  // ── 4. ───────────────────────────────────────────────────────────────────
  await row("ملابس").getByRole("button", { name: "أخفِ ملابس" }).click();
  await page.getByText("أُخفي التصنيف من متجرك.").waitFor();
  await row("قمصان").getByText("مخفي مع أصله").waitFor();
  await shot("categories-phone");
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(`${base}/store/${runId}`);
  const menu = fresh.getByRole("navigation", { name: "التصنيفات" });
  await menu.getByRole("link", { name: "عطور" }).waitFor();
  assert.equal(await fresh.getByRole("link", { name: "ملابس" }).count(), 0);
  await fresh.goto(`${base}/store/${runId}/categories/${shirts.id}`);
  await fresh.getByRole("heading", { name: "هذا القسم غير متاح الآن" }).waitFor();
  await fresh.goto(`${base}/store/${runId}/products?q=${encodeURIComponent("كتان")}`);
  await fresh.getByText("قميص كتان").first().waitFor();
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "category-look-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  moto.stop();
  await prisma.$disconnect();
}
