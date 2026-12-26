/**
 * ق-530 — a shirt in four sizes and three colours, from one page.
 *
 *   1. The merchant picks sizes and colours; twelve combinations show at once. He writes one
 *      quantity for all, hides one, gives one its own price, writes the price after a discount and
 *      what it costs: the page says the percent, the profit and what a shopper will see.
 *   2. «احفظ وانشر» cut off half way keeps what was typed, and the same button finishes the same
 *      product: twelve options, eleven shown, each with its code, stock and cost.
 *   3. The shop sells it at the written price to the dinar.
 *   4. From the product's card the sizes are picked again: one taken out is named and agreed to
 *      first, one added is made, and the quantities already there stay.
 *
 * Run: pnpm product-options:browser
 */
import assert from "node:assert/strict";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `options${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3394, dbUrl });
const SHOTS = process.env.CODIQ_TEST_ARTIFACTS_DIR;

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const shot = async (name) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${name}: wider than the phone by ${wide}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  };
  const press = (name) => page.getByRole("button", { name, exact: true }).click();

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products/add`);
  await page.getByLabel("اسم المنتج").fill("قميص كتان");
  await page.getByLabel("السعر بالدينار العراقي").fill("25000");
  await page.getByLabel("السعر بعد الخصم، اختياري").fill("25000");
  await page.getByText("السعر بعد الخصم يجب أن يكون أقل من السعر.").waitFor();
  await page.getByLabel("السعر بعد الخصم، اختياري").fill("20750");
  assert.match(await page.getByTestId("price-seen").innerText(), /٢٠٬٧٥٠.*٢٥٬٠٠٠.*١٧/);
  await page.getByLabel("الكلفة، لا يراها الزبون").fill("14000");
  assert.match(await page.getByTestId("price-profit").innerText(), /٦٬٧٥٠/);
  for (const size of ["S", "M", "L"]) await press(size);
  await page.getByTestId("option-other-size").fill("٤٤");
  await page.getByTestId("option-other-size").press("Enter");
  for (const colour of ["أسود", "أبيض", "كحلي"]) await press(colour);
  const count = page.getByTestId("option-count");
  await count.getByText("١٢ تركيبة").waitFor();
  assert.equal(await page.getByTestId("option-row").count(), 12);
  await page.getByTestId("option-same-stock").fill("5");
  await press("طبّق");
  await page.getByLabel("السعر M، أبيض").fill("22000");
  await page.getByTestId("option-row").nth(3).getByRole("button", { name: "أخفها" }).click();
  await count.getByText("١١ تركيبة").waitFor();
  await page.getByTestId("product-form-preview").getByText("في المخزون: ٥٥ قطعة").waitFor();
  await shot("options-add-phone");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot("options-add-desktop");
  await page.setViewportSize({ width: 390, height: 844 });

  // ── 2. ───────────────────────────────────────────────────────────────────
  const publish = page.getByTestId("product-save-publish");
  await page.route("**/options", (route) => route.abort());
  await publish.click();
  await page.getByTestId("product-form-failure").getByText("حُفظ المنتج مسودّةً").waitFor();
  assert.equal(await page.getByTestId("option-row").count(), 12);
  await page.unroute("**/options");
  await publish.click();
  await page.getByText("نُشر المنتج، وهو ظاهر للزبائن الآن.").waitFor();
  const read = () =>
    prisma.product.findMany({
      where: { storeId: store.id },
      include: { variants: { include: { costs: true }, orderBy: { position: "asc" } } },
    });
  const [shirt, ...others] = await read();
  assert.equal(others.length, 0, "two presses, one product");
  assert.deepEqual([shirt.isActive, shirt.priceIqd, shirt.compareAtPriceIqd], [true, 20750, 25000]);
  assert.equal(shirt.variants.length, 12);
  assert.equal(shirt.variants.filter((row) => row.isActive).length, 11);
  assert.equal(new Set(shirt.variants.map((row) => row.sku)).size, 12);
  assert.ok(shirt.variants.every((row) => row.stockQuantity === 5));
  assert.ok(shirt.variants.every((row) => row.costs[0].costIqd === 14000));
  assert.equal(shirt.variants.find((row) => row.name === "M، أبيض").priceIqd, 22000);

  // ── 3. ───────────────────────────────────────────────────────────────────
  const shop = await browser.newPage();
  await shop.goto(`${base}/store/${runId}/products/${shirt.id}`);
  await shop.getByText("٢٠٬٧٥٠").first().waitFor();
  await shop.getByText("٢٥٬٠٠٠").first().waitFor();
  assert.equal(await shop.getByTestId("variant-picker").getByRole("button").count(), 11);
  await shop.close();

  // ── 4. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products`);
  await page.getByTestId(`product-variants-toggle-${shirt.sku}`).click();
  await page.getByTestId(`options-open-${shirt.sku}`).click();
  await count.getByText("١١ تركيبة").waitFor();
  await press("كحلي"); // out
  await press("XL"); // in
  await count.getByText("٩ تركيبات").waitFor();
  await shot("options-again-phone");
  await page.getByTestId("options-save").click();
  await page.getByText("تُزال من المنتج", { exact: false }).waitFor();
  await page
    .getByRole("alertdialog")
    .or(page.getByRole("dialog"))
    .getByRole("button", {
      name: "احفظ القياسات والألوان",
    })
    .click();
  await page.getByText("حُفظت القياسات والألوان.").waitFor();
  const [after] = await read();
  assert.equal(after.variants.length, 10);
  assert.ok(after.variants.every((row) => !row.name.includes("كحلي")));
  const pieces = (part) =>
    after.variants.filter((row) => row.name.includes(part)).map((row) => row.stockQuantity);
  assert.deepEqual([pieces("XL"), pieces("44").length + pieces("٤٤").length], [[0, 0], 2]);
  assert.deepEqual(pieces("M"), [5, 5]);
  console.log(JSON.stringify({ suite: "product-options-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
