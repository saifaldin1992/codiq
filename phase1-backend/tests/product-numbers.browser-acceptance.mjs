/**
 * ق-537 — «باقي ٣ قطع» and how many were sold, in the browser.
 *
 *   1. The merchant switches them on from «واجهة المتجر» on his phone.
 *   2. The shopper sees them on the cards, asked for in one request, and on the product's page,
 *      where the count is that of the size he chose; it follows the stock at every showing.
 *   3. Switched off, they are gone, and nothing asks for them.
 *
 * Run: pnpm product-numbers:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { sellLines } from "./helpers/order-staff.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `nums${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3401, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const add = async (name, shelves) => {
    const product = await prisma.product.create({
      data: {
        ...{ storeId: store.id, name, sku: `${runId}-${name}`, priceIqd: 9000 },
        ...{ stockQuantity: shelves[0], isActive: true, publishedAt: new Date() },
      },
    });
    const first = await prisma.productVariant.findFirst({ where: { productId: product.id } });
    const variants = [];
    for (const [index, stockQuantity] of shelves.entries()) {
      const its = { name: ["صغير", "كبير"][index], stockQuantity, isActive: true };
      const more = { storeId: store.id, productId: product.id, sku: `${runId}-${name}-${index}` };
      variants.push(
        index === 0 && first
          ? await prisma.productVariant.update({ where: { id: first.id }, data: its })
          : await prisma.productVariant.create({
              data: { ...its, ...more, priceIqd: 9000, position: index, isDefault: index === 0 },
            })
      );
    }
    return { product, variants };
  };
  const charger = await add("شاحن", [3]);
  await add("حزام", [40]);
  const shirt = await add("قميص", [1, 2]);
  const sell = (quantity, status, orderNumber) =>
    sellLines(prisma, { storeId: store.id, orderNumber: `${runId}-${orderNumber}`, status }, [
      {
        ...{ product: charger.product, variantId: charger.variants[0].id },
        quantity,
        unitPriceIqd: 9000,
      },
    ]);
  await sell(25, "completed", 1);
  await sell(9, "cancelled", 2);

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/settings/storefront`);
  const card = page.getByTestId("storefront-numbers");
  const left = card.getByRole("switch", { name: "إظهار «باقي ٣ قطع»" });
  const sold = card.getByRole("switch", { name: "إظهار كم بيع منه" });
  assert.equal(await left.getAttribute("aria-checked"), "false", "off until he says so");
  const saves = () => page.waitForResponse((one) => one.request().method() === "PUT" && one.ok());
  await Promise.all([saves(), left.click()]);
  await card.locator('[role=switch][aria-checked="true"]').first().waitFor();
  await Promise.all([saves(), sold.click()]);
  await card.locator('[role=switch][aria-checked="true"]').nth(1).waitFor();
  await card.scrollIntoViewIfNeeded();
  await handsOn(page).shot("numbers-card");

  // ── 2. ───────────────────────────────────────────────────────────────────
  const shopper = async (path) => {
    const shop = await (
      await browser.newContext({ viewport: { width: 390, height: 844 } })
    ).newPage();
    const asked = [];
    shop.on("request", (one) => one.url().includes("/product-numbers?") && asked.push(one.url()));
    await shop.goto(`${base}/store/${runId}${path}`);
    return { shop, asked };
  };
  const list = await shopper("/products");
  const cardOf = (name) => list.shop.getByTestId("product-card").filter({ hasText: name });
  const told = (scope) => scope.getByTestId("product-numbers");
  await told(cardOf("شاحن")).waitFor();
  assert.equal(await told(cardOf("شاحن")).innerText(), "باقي ٣ قطع · بيع منه ٢٥ قطعة");
  assert.equal(await told(cardOf("قميص")).innerText(), "باقي ٣ قطع");
  assert.equal(await told(cardOf("حزام")).count(), 0, "a full shelf is not told");
  assert.equal(list.asked.length, 1, "one request for the whole list");
  await handsOn(list.shop).shot("numbers-list");

  const product = await shopper(`/products/${shirt.product.id}`);
  await told(product.shop).getByText("باقي قطعة واحدة").waitFor();
  await product.shop.getByRole("button", { name: /كبير/ }).click();
  await told(product.shop).getByText("باقي قطعتان").waitFor();
  await handsOn(product.shop).shot("numbers-product");
  await prisma.productVariant.update({
    where: { id: shirt.variants[0].id },
    data: { stockQuantity: 3 },
  });
  await product.shop.reload();
  await told(product.shop).getByText("باقي ٣ قطع").waitFor();

  // ── 3. ───────────────────────────────────────────────────────────────────
  for (const one of [left, sold]) await Promise.all([saves(), one.click()]);
  await card.locator('[role=switch][aria-checked="true"]').waitFor({ state: "detached" });
  const after = await shopper("/products");
  await after.shop.getByTestId("product-card").nth(2).waitFor();
  assert.equal(await told(after.shop).count(), 0);
  assert.equal(after.asked.length, 0, "and nothing asks for them");
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "product-numbers-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
