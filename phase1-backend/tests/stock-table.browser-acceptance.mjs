/**
 * ق-533 — the merchant reads and corrects his stock from the phone.
 *
 *   1. Every size shows what is on hand, what is reserved and what is left; no size is «one kind».
 *   2. A number typed over is saved, and said; one under what is reserved is refused with the
 *      reason, and what was typed stays.
 *   3. A sale made meanwhile stands, and the line shows the new number.
 *   4. A search and the two filters narrow the table; the file is offered.
 *   5. The movements say who made the change, and are found by a word.
 *
 * Run: pnpm stock-table:browser
 */
import assert from "node:assert/strict";
import { handsOn, merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { sellLines } from "./helpers/order-staff.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `stock${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3397, dbUrl });

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page } = opened;
  browser = opened.browser;
  const { shot } = handsOn(page);
  const add = async (name, sku, stockQuantity) => {
    const one = { sku: `${runId}-${sku}`, name, priceIqd: 25000, stockQuantity };
    const product = await prisma.product.create({ data: { storeId: store.id, ...one } });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id },
    });
    return { product, variant };
  };
  await add("شاحن سريع", "charger", 40);
  await add("حزام جلد", "belt", 0);
  const shirt = await add("قميص كتان", "S", 9);
  await prisma.productVariant.update({ where: { id: shirt.variant.id }, data: { name: "S" } });
  await prisma.productVariant.create({
    data: {
      ...{ storeId: store.id, productId: shirt.product.id, sku: `${runId}-M`, name: "M" },
      ...{ priceIqd: 25000, stockQuantity: 2, position: 1 },
    },
  });
  const held = { product: shirt.product, variantId: shirt.variant.id, quantity: 3 };
  const order = await sellLines(prisma, { storeId: store.id, orderNumber: "1001", status: "new" }, [
    { ...held, unitPriceIqd: 25000 },
  ]);
  await prisma.inventoryReservation.create({
    data: {
      ...{ storeId: store.id, orderId: order.id, productId: shirt.product.id },
      ...{ variantId: shirt.variant.id, quantity: 3, status: "active" },
    },
  });
  const onHand = async () =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: shirt.variant.id } }))
      .stockQuantity;
  const line = (sku) => page.getByTestId(`stock-line-${runId}-${sku}`);
  const box = line("S").getByRole("textbox");
  const save = line("S").getByRole("button", { name: "احفظ" });

  // ── 1. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products/inventory`);
  await line("S").waitFor();
  assert.equal(await box.inputValue(), "9");
  assert.match(await line("S").innerText(), /S[\s\S]*المحجوز\s*٣\s*المتاح\s*٦/);
  await line("charger").getByText("شكل واحد").waitFor();
  assert.equal(await save.count(), 0, "nothing to save before a number changes");
  await shot("stock-phone");

  // ── 2. ───────────────────────────────────────────────────────────────────
  await box.fill("٢");
  await save.click();
  await line("S").getByText("منها 3 محجوزة لطلبات لم تكتمل").waitFor();
  assert.deepEqual([await onHand(), await box.inputValue()], [9, "٢"]);
  await shot("stock-refused-phone");
  await box.fill("١٢");
  await save.click();
  await page.getByText("حُفظ العدد، وكُتب في حركة المخزون باسمك.").waitFor();
  assert.equal(await onHand(), 12);
  await line("S")
    .filter({ hasText: /المتاح\s*٩/ })
    .waitFor();

  // ── 3. ───────────────────────────────────────────────────────────────────
  await prisma.productVariant.update({
    where: { id: shirt.variant.id },
    data: { stockQuantity: 11 },
  });
  await box.fill("20");
  await save.click();
  await line("S").getByText("كان 12 وصار 11").waitFor();
  assert.equal(await onHand(), 11);
  await save.click();
  await page.getByTestId("stock-saved").waitFor();
  assert.equal(await onHand(), 20, "pressed again, over the number he was told");

  // ── 4. ───────────────────────────────────────────────────────────────────
  await page.getByRole("button", { name: "لا يُباع منه" }).click();
  await line("belt").waitFor();
  assert.equal(await page.getByTestId("stock-table").getByRole("textbox").count(), 1);
  await page.getByRole("button", { name: "قارب النفاد" }).click();
  await line("M").waitFor();
  assert.equal(await line("belt").count(), 0);
  await page.getByRole("button", { name: "الكل" }).click();
  await page.getByLabel("ابحث بالاسم أو القياس أو الرمز").fill("شاحن");
  await line("S").waitFor({ state: "detached" });
  await line("charger").waitFor();
  const file = page.getByRole("link", { name: "نزّل ملف" });
  const answer = await page.request.get(new URL(await file.getAttribute("href"), base).href);
  assert.ok(answer.ok() && answer.headers()["content-type"].includes("spreadsheet"));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel("ابحث بالاسم أو القياس أو الرمز").fill("");
  await line("S").waitFor();
  await shot("stock-desktop");

  // ── 5. ───────────────────────────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/products/movements`);
  await page.getByText("تعديل من جدول المخزون").first().waitFor();
  await page.getByText("صاحب المتجر").first().waitFor();
  await shot("movements-desktop");
  await page.getByTestId("inventory-movements-filter").fill("كلمة لا توجد");
  await page.getByText("لا توجد حركة لمنتج بهذا الاسم.").waitFor();
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "stock-table-browser", ok: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
