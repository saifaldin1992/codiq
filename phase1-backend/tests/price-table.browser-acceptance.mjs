/**
 * ق-532 — the merchant changes many prices from his phone, and an employee sees no cost.
 *
 *   1. The table shows what a product costs, sells at and earns, and which one is sold out.
 *   2. Picking all and writing a percent shows the old and the new price first, and says whose
 *      price falls under its cost; one press changes them all, one takes them back.
 *   3. A percent of a hundred, or no number, cannot be sent.
 *   4. An order employee reads the table with no cost, no profit and nothing to pick.
 *
 * Run: pnpm price-table:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { orderStaffOnPage } from "./helpers/order-staff.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `prices${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3396, dbUrl });
const GOODS = [
  ["قميص كتان", 25000, 14000, 48],
  ["فستان صيفي", 45000, 27000, 12],
  ["بنطلون جينز", 35000, 34000, 30],
  ["عطر ليالي", 60000, 31000, 9],
  ["شاحن سريع", 18000, 9000, 0],
];

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const { press, shot } = handsOn(page);
  for (const [name, priceIqd, costIqd, stockQuantity] of GOODS) {
    const sku = `${runId}-${stockQuantity}`;
    const one = { sku, name, priceIqd, stockQuantity };
    const product = await prisma.product.create({ data: { storeId: store.id, ...one } });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id },
    });
    await prisma.variantCost.create({
      data: { storeId: store.id, variantId: variant.id, costIqd },
    });
  }
  const prices = async () => {
    const rows = await prisma.product.findMany({ where: { storeId: store.id } });
    return GOODS.map(([name]) => rows.find((row) => row.name === name).priceIqd);
  };
  const row = (stock) => page.getByTestId(`price-row-${runId}-${stock}`);

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products/table`);
  await row(48).waitFor();
  const words = (await row(48).innerText()).split("\n").filter((line) => line.trim());
  assert.deepEqual(words.slice(0, 5), ["قميص كتان", "الكلفة", "١٤٬٠٠٠", "السعر", "٢٥٬٠٠٠"]);
  assert.match(await row(48).innerText(), /١١٬٠٠٠\s*٤٤٪/);
  await row(0).getByText("نفد").waitFor();
  await shot("prices-phone");

  // ── 2. ───────────────────────────────────────────────────────────────────
  await page.getByLabel("اختر الكل").check();
  await page.getByRole("heading", { name: "تعديل ٥ منتجات" }).waitFor();
  await page.getByTestId("price-action-down").click();
  await page.getByLabel("النسبة").fill("10");
  const preview = await page.getByTestId("price-preview").innerText();
  assert.ok(/٢٥٬٠٠٠|١٨٬٠٠٠/.test(preview) && preview.includes("ومنتجين غيرها"), preview);
  await page.getByText("سعر أقل من الكلفة: منتج واحد.").waitFor();
  await shot("prices-change-phone");
  await press("غيّر سعر ٥ منتجات");
  await page.getByText("تغيّر سعر ٥ منتجات.").waitFor();
  assert.deepEqual(await prices(), [22500, 40500, 31500, 54000, 16250]);
  await row(48).getByText("٢٢٬٥٠٠").waitFor();
  await press("تراجع");
  await page.getByText("عادت الأسعار كما كانت.").waitFor();
  assert.deepEqual(
    await prices(),
    GOODS.map((one) => one[1])
  );

  // ── 3. ───────────────────────────────────────────────────────────────────
  await page.getByLabel("اختر قميص كتان").check();
  await page.getByTestId("price-action-down").click();
  const send = page.getByRole("button", { name: "غيّر سعر منتج واحد" });
  assert.ok(await send.isDisabled(), "no number yet");
  await page.getByLabel("النسبة").fill("100");
  assert.ok(await send.isDisabled(), "a hundred percent off");
  await page.getByTestId("price-action-set").click();
  await page.getByLabel("السعر الجديد").fill("٢٦٥٠٠");
  await send.click();
  await page.getByText("تغيّر سعر منتج واحد.").waitFor();
  assert.equal((await prices())[0], 26500);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel("اختر عطر ليالي").check();
  await shot("prices-desktop");

  // ── 4. ───────────────────────────────────────────────────────────────────
  const his = await browser.newPage();
  await orderStaffOnPage(his, base, { slug: runId, merchant: opened, testId: runId });
  await his.goto(`${base}/staff/stores/${runId}/dashboard/price-table`);
  await his.getByTestId(`price-row-${runId}-48`).waitFor();
  const read = await his.getByTestId("price-table").innerText();
  assert.ok(read.includes("٢٦٬٥٠٠") && !/الكلفة|الربح|١٤٬٠٠٠/.test(read), read);
  assert.equal(await his.getByRole("checkbox").count(), 0, "nothing to pick for him");
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "price-table-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
