/**
 * ق-471 — the merchant opens one order on his phone.
 *
 *   1. What he acts on is in the first view: the number, where it stands, a call to the
 *      customer, the label, the invoice and the next step; what was bought comes before every other panel.
 *   2. A line carries its colour and size, on the page and on the label; a product of one kind
 *      is named once. The place, the status and the source are in Arabic.
 *   3. «إلغاء الطلب» asks first: «لا» leaves the order as it is, and one press never cancels.
 *   4. ق-481: a small picture beside each line that has one, «الخصم» only when there is one, and
 *      «رسالة إلى الزبون» only when the buyer has an account to read it with; «السوق» is the
 *      heading of a market order alone.
 *   5. ق-510: the WhatsApp message follows the order: its next state and its courier's name are in
 *      it with no reload, and a message picked by hand stays while the state is the same.
 *   6. ق-510: «مكتملة» asks first, with the order's number and the money counted as received.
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
const PICTURE = Buffer.from(
  "89504e470d0a1a0a0000000d494844520000000200000002080600000072b60d240000000970485973000003e8000003e801b57b526b000000114944415408d763e0d10bfb0fc20c300600322c063d26facb460000000049454e44ae426082",
  "hex"
);

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const shirt = await prisma.product.create({
    data: { storeId: store.id, sku: `${runId}-s`, name: SHIRT, priceIqd: 25000, stockQuantity: 9 },
  });
  const pictureOf = (sortOrder) =>
    prisma.productImage.create({
      data: {
        storeId: store.id,
        productId: shirt.id,
        objectKey: `${runId}/${sortOrder}`,
        contentType: "image/webp",
        byteSize: 10,
        sortOrder,
      },
    });
  const [, first] = [await pictureOf(2), await pictureOf(1)];
  const line = (productName, variantName, quantity, unitPriceIqd, addons = []) => ({
    ...(productName === SHIRT ? { productId: shirt.id } : {}),
    productName,
    variantName,
    sku: `${runId}-${productName.length}`,
    quantity,
    unitPriceIqd,
    lineTotalIqd: quantity * unitPriceIqd,
    addons,
  });
  const wrap = [{ id: "1", name: "تغليف هدية", priceIqd: 2000 }];
  // Yesterday at 10:58 in the morning, as wide as an hour is written: what comes first is the same
  // at any hour.
  const yesterday = new Date();
  yesterday.setUTCHours(7 - 24, 58);
  const order = await prisma.storeOrder.create({
    data: {
      storeId: store.id,
      orderNumber: "1024",
      createdAt: yesterday,
      status: "new",
      source: "storefront",
      paymentMethodCode: "cod",
      customerName: "زينب كاظم حسين",
      recipientPhone: `+964771${digits}`,
      shippingGovernorate: "Baghdad",
      shippingAddressLine1: "الكرادة، شارع 62",
      subtotalIqd: 65000,
      deliveryFeeIqd: 5000,
      totalIqd: 70000,
      items: { create: [line(SHIRT, "أحمر / L", 2, 25000), line(LAMP, LAMP, 1, 15000)] },
      statusEvents: { create: { storeId: store.id, toStatus: "new", actorKind: "customer" } },
    },
  });
  const buyer = (data) =>
    prisma.customer.create({ data: { storeId: store.id, fullName: "زينب كاظم", ...data } });
  const another = (orderNumber, data) =>
    prisma.storeOrder.create({
      data: {
        storeId: store.id,
        orderNumber,
        status: "new",
        source: "storefront",
        customerName: "زينب كاظم",
        subtotalIqd: 15000,
        totalIqd: 15000,
        items: { create: [line(LAMP, LAMP, 1, 15000)] },
        ...data,
      },
    });
  const guests = await another("1025", { customerId: (await buyer({ isGuest: true })).id });
  const members = await another("1026", {
    customerId: (await buyer({ passwordHash: "x" })).id,
    discountIqd: 2000,
    totalIqd: 13000,
  });
  const market = await another("1027", {
    customerId: (await buyer({ passwordHash: "x" })).id,
    ...{ viaMarket: true, status: "preparation" },
    ...{ shippingGovernorate: "Baghdad", shippingAddressLine1: order.shippingAddressLine1 },
    items: { create: [line(LAMP, LAMP, 1, 13000), line(LAMP, LAMP, 1, 15000, wrap)] },
  });
  const leaving = await another("1028", {
    status: "preparation",
    recipientPhone: order.recipientPhone,
  });
  const now = () => prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });

  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await opened.phone("merchant");
  await signInMerchantOnPage(page, base, email, password);
  // The bytes are the bucket's business; which picture is asked for is the page's.
  await page.route("**/images/*", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: PICTURE })
  );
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
    `2 × ${SHIRT} — أحمر / L`,
    `1 × ${LAMP}`,
  ]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/label.png` });
  await page.getByRole("dialog").getByRole("button", { name: "إغلاق" }).click();
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/order.png`, fullPage: true });

  // ── 4. the picture, the discount and the message (ق-481) ─────────────────
  const pictures = page.getByTestId("order-items").locator("img");
  assert.equal(await pictures.count(), 1, "the line of a product with a picture shows it");
  const source = await pictures.getAttribute("src");
  assert.ok(source.endsWith(`/images/${first.id}?v=thumb`), source);
  const discount = page.getByTestId("order-items").getByText("الخصم");
  const message = page.getByRole("heading", { name: "رسالة إلى الزبون" });
  const heading = page.getByRole("heading", { name: "السوق", exact: true });
  const shown = async () => [await discount.count(), await message.count(), await heading.count()];
  assert.deepEqual(await shown(), [0, 0, 0], "no discount, and nobody to read a message");
  const open = async (id) => {
    await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/${id}`);
    await page.getByTestId("order-whatsapp-panel").waitFor();
  };
  await open(guests.id);
  assert.deepEqual(await shown(), [0, 0, 0], "a guest has no account to read it with");
  await open(members.id);
  await message.waitFor();
  assert.deepEqual(await shown(), [1, 1, 0], "the store's own order names no market");
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/member.png`, fullPage: true });
  await open(market.id);
  await heading.waitFor();
  assert.deepEqual(await shown(), [0, 1, 1]);
  // ق-543: the papers name the paid extra, so the two lines of one product are told apart.
  for (const [name, find] of [
    ["label", (dialog) => dialog.getByTestId("label-items").locator("li")],
    ["invoice", (dialog) => dialog.locator("table").first().locator("tbody tr")],
  ]) {
    await page.getByTestId(`order-print-${name}`).click();
    const rows = find(page.getByRole("dialog"));
    await rows.first().waitFor();
    const wrapped = (await rows.allInnerTexts()).map((row) => row.includes(`${LAMP} + تغليف هدية`));
    assert.deepEqual(wrapped.sort(), [false, true], name);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/extra-${name}.png` });
    await page.getByRole("dialog").getByRole("button", { name: "إغلاق" }).click();
  }

  // ── 5. the message follows the order ─────────────────────────────────────
  await open(leaving.id);
  const occasion = page.getByTestId("order-whatsapp-template");
  const panel = page.getByTestId("order-whatsapp-panel");
  assert.equal(await occasion.inputValue(), "orderCreated");
  const courier = page.getByTestId("delivery-fields").getByRole("combobox").first();
  await courier.fill("سيف كريم");
  await page.getByTestId("order-move-out_for_delivery").click();
  await panel.getByText("سيف كريم").waitFor({ timeout: 5_000 });
  assert.equal(await occasion.inputValue(), "courierDispatched");
  await occasion.selectOption("orderCreated");
  await courier.fill("مروان علي");
  const again = page.waitForResponse(
    (response) => response.url().endsWith("/whatsapp") && response.ok()
  );
  await page.getByTestId("delivery-save").click();
  await again;
  assert.equal(await occasion.inputValue(), "orderCreated", "his own choice stays");
  await occasion.selectOption("courierDispatched");
  await panel.getByText("مروان علي").waitFor();

  // ── 6. completing asks first ─────────────────────────────────────────────
  const states = async (id) =>
    (await prisma.storeOrder.findUniqueOrThrow({ where: { id } })).status;
  const asks = page.getByTestId("confirm-dialog");
  await page.getByTestId("order-move-completed").click();
  await asks.waitFor({ timeout: 5_000 });
  const waits = page.getByTestId("confirm-cancel");
  assert.ok(await waits.evaluate((no) => no === document.activeElement), "it waits on «إلغاء»");
  const asked = await asks.innerText();
  assert.ok(asked.includes("1028") && asked.includes("15,000"), asked);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/complete.png` });
  await page.getByTestId("confirm-cancel").click();
  await asks.waitFor({ state: "detached" });
  assert.equal(await states(leaving.id), "out_for_delivery", "«لا» leaves it");
  await page.getByTestId("order-move-completed").click();
  await page.getByTestId("confirm-accept").click();
  await page.getByTestId("order-move-completed").waitFor({ state: "detached" });
  assert.equal(await states(leaving.id), "completed");
  assert.equal(await occasion.inputValue(), "orderCompleted");
  await open(order.id);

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
