/**
 * ق-531 — a phone with the phones' own boxes, a saved list of sizes, and Google's own words.
 *
 *   1. Choosing the category «هواتف» opens the phones' boxes; an empty one reaches no shopper.
 *   2. The sizes and colours picked are kept under a name; the next product gets them at a press.
 *   3. The preview shows what is written for Google, and the published page's head and tab say it.
 *   4. The shop shows the specs in the order of the boxes. Changed from the product's card, they
 *      change on the page.
 *
 * Run: pnpm product-words:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `words${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3395, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const { press, shot } = handsOn(page);
  const phones = await prisma.productCategory.create({
    data: { storeId: store.id, name: "الهواتف", normalizedName: "الهواتف" },
  });

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products/add`);
  await page.getByLabel("اسم المنتج").fill("هاتف نور");
  await page.getByLabel("السعر بالدينار العراقي").fill("465000");
  await page.getByText("مواصفات منتج عام").waitFor();
  await page.getByLabel("التصنيف").selectOption(phones.id);
  await page.getByText("مواصفات هواتف").waitFor();
  await page.getByLabel("الشاشة").fill("6.7 بوصة");
  await page.getByLabel("الذاكرة").fill("256 غيغابايت");

  // ── 2. ───────────────────────────────────────────────────────────────────
  for (const name of ["أسود", "أبيض"]) await press(name);
  await press("احفظ القائمة لمنتجاتي");
  await page.getByLabel("اسم القائمة").fill("ألوان الهواتف");
  await press("احفظ القائمة");
  await page.getByText("حُفظت القائمة. تجدها عند إضافة أي منتج.").waitFor();
  await page.getByRole("button", { name: "ألوان الهواتف" }).waitFor();

  // ── 3. ───────────────────────────────────────────────────────────────────
  const google = page.getByTestId("google-preview");
  await google.getByText("هاتف نور — اسم متجرك").waitFor();
  await page.getByLabel("العنوان في كوكل").fill("هاتف نور أصلي بضمان سنة");
  await page.getByLabel("الوصف في كوكل").fill("توصيل إلى كل المحافظات.");
  await google.getByText("هاتف نور أصلي بضمان سنة").waitFor();
  await google.getByText("توصيل إلى كل المحافظات.").waitFor();
  await shot("words-add-phone");
  await page.getByTestId("product-save-publish").click();
  await page.getByText("نُشر المنتج، وهو ظاهر للزبائن الآن.").waitFor();
  await page.getByRole("button", { name: "ألوان الهواتف" }).click();
  await page.getByTestId("option-count").getByText("تركيبتان").waitFor();
  const product = await prisma.product.findFirstOrThrow({ where: { storeId: store.id } });

  // ── 4. ───────────────────────────────────────────────────────────────────
  let shop = await browser.newPage();
  const address = `${base}/store/${runId}/products/${product.id}`;
  const html = await (await shop.goto(address)).text();
  assert.ok(html.includes("<title>هاتف نور أصلي بضمان سنة</title>"), "the head says it");
  assert.ok(html.includes("توصيل إلى كل المحافظات."));
  const said = async () => {
    const box = shop.getByTestId("product-details").locator("dl").first();
    return (await box.innerText()).split("\n").filter((line) => line.trim());
  };
  assert.deepEqual(await said(), ["المواصفات", "الذاكرة", "256 غيغابايت", "الشاشة", "6.7 بوصة"]);
  assert.equal(await shop.title(), "هاتف نور أصلي بضمان سنة");
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products`);
  await press("تعديل");
  await page.getByText("مواصفات هواتف").waitFor();
  assert.equal(await page.getByLabel("الذاكرة").inputValue(), "256 غيغابايت");
  await page.getByLabel("الذاكرة").fill("");
  await page.getByLabel("الضمان").fill("سنة");
  await page.getByLabel("العنوان في كوكل").fill("");
  await shot("words-edit-phone");
  await press("حفظ");
  await page.getByText("مواصفات هواتف").waitFor({ state: "detached" });
  shop = await browser.newPage(); // another shopper: the first one's browser keeps its answer a while
  await shop.goto(address);
  assert.deepEqual(await said(), ["المواصفات", "الشاشة", "6.7 بوصة", "الضمان", "سنة"]);
  await shop.waitForFunction(() => document.title.startsWith("هاتف نور — "));
  console.log(JSON.stringify({ suite: "product-words-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
