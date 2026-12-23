/**
 * ق-479 — the merchant's phone, from a return to the shelf.
 *
 *   1. «وافق وأرجِع» asks first: a «no» changes nothing; a «yes» returns the order, says where its
 *      pieces are, and one press opens «فحص المرتجعات» with them.
 *   2. An approved exchange asks too, and says when the first pieces come.
 *   3. The page of a returned order leads to the inspection as well.
 *   4. The stock of an option: an empty number is named; a sale made since the form was opened is
 *      not written over — the reason shows, what he typed stays, and the same button then saves.
 *
 * Run: pnpm returns-stock:browser
 */
import assert from "node:assert/strict";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `shelf${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3371, dbUrl });
const SHOTS = process.env.SHOTS;

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId });
  const { store, page, errors } = opened;
  browser = opened.browser;
  const dashboard = `${base}/merchant/stores/${runId}/dashboard`;
  const shot = (name) =>
    SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null;

  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      sku: `${runId}-P`,
      name: "قميص قطن",
      priceIqd: 20000,
      stockQuantity: 5,
      isActive: true,
    },
  });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const stock = async () =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stockQuantity;
  const customer = await prisma.customer.create({
    data: { storeId: store.id, fullName: "سارة حسن", isGuest: true },
  });

  /** A delivered order its customer asks to give back. */
  async function asked(orderNumber, kind) {
    const order = await prisma.storeOrder.create({
      data: {
        storeId: store.id,
        customerId: customer.id,
        orderNumber,
        status: "completed",
        source: "storefront",
        paymentStatus: "paid",
        customerName: "سارة حسن",
        recipientPhone: "07800000001",
        subtotalIqd: 20000,
        totalIqd: 20000,
        items: {
          create: {
            productId: product.id,
            variantId: variant.id,
            sku: variant.sku,
            productName: "قميص قطن",
            quantity: 1,
            unitPriceIqd: 20000,
            lineTotalIqd: 20000,
          },
        },
        inventoryReservations: {
          create: {
            productId: product.id,
            variantId: variant.id,
            quantity: 1,
            status: "consumed",
            consumedAt: new Date(),
          },
        },
      },
    });
    await prisma.returnRequest.create({
      data: {
        storeId: store.id,
        orderId: order.id,
        customerId: customer.id,
        kind,
        reason: "المقاس صغير",
        reversalDeadline: new Date(Date.now() + 5 * 86_400_000),
      },
    });
    return order;
  }
  const status = async (order) =>
    (await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } })).status;
  const accept = page.getByTestId("confirm-accept");

  // ── 1. a refund ──────────────────────────────────────────────────────────
  const refund = await asked("1001", "refund");
  await page.goto(`${dashboard}/orders/returns`);
  const approve = page.getByRole("button", { name: "وافق وأرجِع" }).first();
  await approve.click();
  await page.getByText("هل تريد إرجاع الطلب 1001؟").waitFor();
  await shot("return-ask");
  await page.getByTestId("confirm-cancel").click();
  assert.equal(await status(refund), "completed", "ق-479: a no is a no");
  await approve.click();
  await accept.click();
  await page.getByTestId("return-approved").waitFor();
  assert.equal(await status(refund), "returned");
  await shot("return-approved");
  await page.getByTestId("open-return-inspection").click();
  await page.getByTestId("inventory-returns-list").getByText("قميص قطن").waitFor();
  assert.equal(await stock(), 5, "it waits for his word");
  await page.getByRole("button", { name: "أرجعها للرف" }).click();
  await page.getByTestId("inventory-returns-empty").waitFor();
  assert.equal(await stock(), 6);

  // ── 2. an exchange ───────────────────────────────────────────────────────
  await asked("1002", "exchange");
  await page.goto(`${dashboard}/orders/returns`);
  await page.getByRole("button", { name: "وافق وأرسل البديل" }).click();
  await page.getByText("هل تريد إرسال بديل عن الطلب 1002؟").waitFor();
  await accept.click();
  await page.getByTestId("return-approved").getByText("حين يصل إلى الزبون").waitFor();
  await page.getByTestId("return-exchange-order").waitFor();

  // ── 3. the order's own page ──────────────────────────────────────────────
  await page.goto(`${dashboard}/orders/${refund.id}`);
  await page.getByTestId("open-return-inspection").click();
  await page.waitForURL((url) => url.pathname.endsWith("/products/inventory"));

  // ── 4. the stock of an option ────────────────────────────────────────────
  await page.goto(`${dashboard}/products`);
  await page.getByRole("button", { name: "المتغيرات (1)" }).click();
  await page.getByRole("button", { name: "ضبط المخزون" }).click();
  const box = page.getByLabel("الكمية الجديدة للمتغير");
  const save = page.getByRole("button", { name: "حفظ مخزون المتغير" });
  const refused = page.getByTestId("stock-form-failure");
  assert.equal(await box.inputValue(), "6");
  await box.fill("");
  await save.click();
  await refused.getByText("الكمية الجديدة للمتغير").waitFor();
  assert.equal(await stock(), 6, "ق-479: an empty box is not a zero");
  await prisma.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: 4 } });
  await box.fill("20");
  await save.click();
  await refused.getByText("كان 6 وصار 4").waitFor();
  assert.equal(await stock(), 4, "ق-479: the sale made meanwhile stands");
  assert.equal(await box.inputValue(), "20", "ق-479: what he typed stays");
  await shot("stock-refused");
  await save.click();
  await page.getByText("تم تحديث مخزون المتغير.").waitFor();
  assert.equal(await stock(), 20);

  assert.deepEqual(errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "returns-stock-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
