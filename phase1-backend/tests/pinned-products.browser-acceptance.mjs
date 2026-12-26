/**
 * ق-536 — the merchant pins products from his phone, and the shopper meets them first.
 *
 *   1. He chooses them in the product picker, puts one first, and is told when he chose too many.
 *   2. The front page opens with them under «مختارات المتجر», and so does the list of products;
 *      a shopper who asks for the newest gets the newest.
 *
 * Run: pnpm pinned-products:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pins${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3400, dbUrl });
const NAMES = Array.from({ length: 12 }, (_, index) => `عطر رقم ${index + 1}`);

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const { shot } = handsOn(page);
  for (const [index, name] of NAMES.entries())
    await prisma.product.create({
      data: {
        ...{ storeId: store.id, name, sku: `${runId}-${index}`, priceIqd: 9000 },
        ...{ stockQuantity: 5, isActive: true, publishedAt: new Date() },
        createdAt: new Date(Date.now() - (NAMES.length - index) * 60_000),
      },
    });

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/settings/collections`);
  const card = page.getByTestId("pinned-products");
  await card.getByText("لم تختر منتجاً لأول المتجر بعد.").waitFor();
  await card.getByTestId("pinned-pick").click();
  const picker = page.getByTestId("product-picker");
  const pick = (name) =>
    picker.getByTestId("picker-candidate").filter({ hasText: name }).last().click();
  await picker.getByTestId("picker-candidate").nth(11).waitFor();
  for (const name of NAMES.slice(1)) await pick(name);
  await picker.getByText("١٠ منتجات على الأكثر. أزل ما زاد.").waitFor();
  assert.ok(await picker.getByTestId("picker-done").isDisabled(), "eleven are not taken");
  for (const name of NAMES.slice(4)) await pick(name);
  assert.match(await picker.getByTestId("picker-count").innerText(), /3|٣/);
  await picker.getByTestId("picker-done").click();
  await card.getByText("حُفظت منتجات أول المتجر.").waitFor();
  const third = card.getByRole("listitem").filter({ hasText: NAMES[3] });
  await third.getByRole("button", { name: "أعلى" }).click();
  await card.getByRole("listitem").nth(1).filter({ hasText: NAMES[3] }).waitFor();
  await page.waitForTimeout(500);
  await page.reload();
  await card.getByRole("listitem").nth(2).waitFor();
  const rows = await card.getByRole("listitem").allInnerTexts();
  const expected = [NAMES[1], NAMES[3], NAMES[2]];
  assert.deepEqual(
    rows.map((text) => text.trim()),
    expected
  );
  await shot("pinned-card");

  // ── 2. ───────────────────────────────────────────────────────────────────
  const shop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await shop.goto(`${base}/store/${runId}`);
  const rail = shop.getByTestId("home-rail-pinned");
  await rail.getByRole("heading", { name: "مختارات المتجر" }).waitFor();
  const first = await shop.locator("[data-testid^=home-rail-]").first().getAttribute("data-testid");
  assert.equal(first, "home-rail-pinned");
  await handsOn(shop).shot("pinned-home");
  const named = async () => {
    await shop
      .getByRole("heading", { name: /عطر رقم/ })
      .nth(11)
      .waitFor();
    return (await shop.getByRole("heading", { name: /عطر رقم/ }).allInnerTexts()).slice(0, 4);
  };
  await shop.goto(`${base}/store/${runId}/products`);
  assert.deepEqual(await named(), [...expected, NAMES[11]]);
  await handsOn(shop).shot("pinned-list");
  await shop.getByLabel("ترتيب المنتجات").selectOption({ label: "الأحدث" });
  await shop.waitForURL(/sort=newest/);
  await shop
    .getByRole("heading", { name: /عطر رقم/ })
    .first()
    .filter({ hasText: NAMES[11] })
    .waitFor();
  assert.deepEqual(await named(), [NAMES[11], NAMES[10], NAMES[9], NAMES[8]]);
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "pinned-products-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
