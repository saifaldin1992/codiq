/**
 * ق-471 — the merchant opens one order on his phone.
 *
 *   1. What he acts on is in the first view: the number, where it stands, a call to the
 *      customer, the label, the invoice and the next step; what was bought comes before every other panel.
 *   2. A line carries its colour and size, on the page and on the label; a product of one kind
 *      is named once. The place, the status and the source are in Arabic.
 *   3. «إلغاء الطلب» asks first: «لا» leaves the order as it is, and one press never cancels.
 *
 * Run: pnpm order-page:browser
 */
import assert from "node:assert/strict";
import {
  merchantWithStore,
  phoneBrowser,
  signInMerchantOnPage,
} from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `page${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3364, dbUrl });
const SHIRT = "قميص قطن";
const LAMP = "مصباح مكتب";

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const line = (productName, variantName, quantity, unitPriceIqd) => ({
    productName,
    variantName,
    sku: `${runId}-${productName.length}`,
    quantity,
    unitPriceIqd,
    lineTotalIqd: quantity * unitPriceIqd,
  });
  const order = await prisma.storeOrder.create({
    data: {
      storeId: store.id,
      orderNumber: "1024",
      status: "new",
      source: "storefront",
      paymentMethodCode: "cod",
      customerName: "زينب كاظم حسين",
      recipientPhone: `+964771${digits}`,
      shippingGovernorate: "Baghdad",
      shippingAddressLine1: "الكرادة، شارع ٦٢",
      subtotalIqd: 65000,
      deliveryFeeIqd: 5000,
      totalIqd: 70000,
      items: { create: [line(SHIRT, "أحمر / L", 2, 25000), line(LAMP, LAMP, 1, 15000)] },
      statusEvents: { create: { storeId: store.id, toStatus: "new", actorKind: "customer" } },
    },
  });
  const now = () => prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });

  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await opened.phone("merchant");
  await signInMerchantOnPage(page, base, email, password);
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/${order.id}`);
  await page.getByTestId("order-items").waitFor();
  await page.getByTestId("order-whatsapp-panel").waitFor();

  // ── 1. what he acts on ───────────────────────────────────────────────────
  const { height } = page.viewportSize();
  const bottomOf = async (name) => {
    const box = await page.getByTestId(name).boundingBox();
    return box.y + box.height;
  };
  for (const name of ["order-call", "order-print-label", "order-print-invoice", "order-moves"])
    assert.ok((await bottomOf(name)) <= height, `${name} is in the first view`);
  assert.equal(
    await page.getByTestId("order-call").getAttribute("href"),
    `tel:+964771${digits}`,
    "one press calls her"
  );
  const top = async (name) => (await page.getByTestId(name).boundingBox()).y;
  const [items, recipient, whatsapp] = [
    await top("order-items"),
    await top("order-recipient"),
    await top("order-whatsapp-panel"),
  ];
  assert.ok(items < recipient && recipient < whatsapp, "what and for whom, then the rest");

  // ── 2. the whole line, and Arabic words ──────────────────────────────────
  const names = page.getByTestId("order-line-name");
  assert.deepEqual(await names.allInnerTexts(), [`${SHIRT} — أحمر / L`, LAMP]);
  const words = await page.locator("main").innerText();
  assert.match(words, /بغداد/);
  assert.match(words, /موقع المتجر/);
  assert.match(await page.getByTestId("order-payment").innerText(), /الدفع عند الاستلام/);
  assert.doesNotMatch(words, /Baghdad|storefront|\bnew\b|\bcod\b/i, "no code of the server's");
  await page.getByTestId("order-print-label").click();
  const label = page.getByTestId("label-items");
  await label.waitFor();
  assert.deepEqual(await label.locator("li").allInnerTexts(), [
    `٢ × ${SHIRT} — أحمر / L`,
    `١ × ${LAMP}`,
  ]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/label.png` });
  await page.getByRole("dialog").getByRole("button", { name: "إغلاق" }).click();
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/order.png`, fullPage: true });

  // ── 3. cancelling asks first ─────────────────────────────────────────────
  const cancel = page.getByTestId("order-moves").getByRole("button", { name: "إلغاء الطلب" });
  await cancel.click();
  const question = page.getByTestId("confirm-dialog");
  await question.getByText("هل تريد إلغاء الطلب 1024؟").waitFor();
  assert.equal((await now()).status, "new", "a press alone cancels nothing");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ask.png` });
  await page.getByTestId("confirm-cancel").click();
  await question.waitFor({ state: "detached" });
  assert.equal((await now()).status, "new", "«لا» leaves it");
  await cancel.click();
  await page.getByTestId("confirm-accept").click();
  await page.getByText("هذه حالة نهائية؛ لا توجد انتقالات إضافية.").waitFor();
  assert.equal((await now()).status, "cancelled");

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "order-page browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
