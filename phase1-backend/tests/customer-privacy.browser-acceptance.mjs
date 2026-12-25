/**
 * ق-505 on a phone — who stands behind the store, and «احذف بياناتي».
 *
 *   1. The merchant writes his legal name and licence number; both are at the foot of his store.
 *   2. A shopper with no account asks from the store's page: a wrong pair is one sentence, and
 *      the right one is told that the store answers.
 *   3. The merchant sees him on «خصوصية الزبائن»; «رجوع» deletes nothing; then what goes and what
 *      stays is on the sheet, and one press deletes him.
 *   4. The terms a visitor opens from the footer have no blank in them.
 *
 * Run: pnpm customer-privacy:browser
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

const runId = `pvc${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3397, dbUrl });
const shop = `${base}/store/${runId}`;
const NAME = "هدى كاظم";

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const { store, email, password } = await merchantWithStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+9647${String(Date.now()).slice(-9)}`,
  });
  const inStore = { storeId: store.id };
  await prisma.deliveryRate.create({
    data: { ...inStore, governorate: "Baghdad", amountIqd: 5000, isEnabled: true },
  });
  const { id: productId } = await prisma.product.create({
    data: { ...inStore, sku: "PV-1", name: "كوب", priceIqd: 9000, stockQuantity: 9 },
  });

  const opened = await phoneBrowser();
  browser = opened.browser;
  const wide = (page) =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  // ── 1. who stands behind the store ───────────────────────────────────────
  const merchant = await opened.phone("merchant");
  await signInMerchantOnPage(merchant, base, email, password);
  const desk = `${base}/merchant/stores/${runId}/dashboard`;
  await merchant.goto(`${desk}/settings/storefront`);
  await merchant.getByTestId("legal-name").fill("شركة الهدى للتجارة");
  await merchant.getByTestId("licence-number").fill("ب-4471");
  const card = merchant.getByTestId("storefront-legal");
  const saved = merchant.waitForResponse(
    (answer) => answer.url().endsWith("/storefront") && answer.request().method() !== "GET"
  );
  await card.getByRole("button").click();
  assert.equal((await saved).status(), 200);
  const guest = await opened.phone("guest");
  await guest.goto(`${shop}/products/${productId}`);
  const foot = guest.getByTestId("footer-legal");
  await foot.getByText("شركة الهدى للتجارة").waitFor();
  await foot.getByText("ب-4471").waitFor();

  // ── 2. he asks ───────────────────────────────────────────────────────────
  const buyer = await opened.phone("buyer");
  const placed = await buyer.request.post(`${base}/api/store/${runId}/checkout/landing`, {
    headers: { origin: base, "idempotency-key": `${runId}-idempotency-key` },
    data: {
      fullName: NAME,
      phone: `0776${digits}`,
      governorate: "Baghdad",
      city: "بغداد",
      fullAddress: "الكرادة",
      quantity: 1,
      variantId: (await prisma.productVariant.findFirstOrThrow({ where: { productId } })).id,
    },
  });
  assert.equal(placed.status(), 201, await placed.text());
  const { orderNumber, id: orderId } = (await placed.json()).order;
  await prisma.storeOrder.update({ where: { id: orderId }, data: { status: "completed" } });
  await guest.getByTestId("footer-privacy-link").click();
  await guest.waitForURL(/\/privacy$/);
  await guest.getByTestId("store-privacy").getByText("موقعك على الخريطة").waitFor();
  assert.ok((await wide(guest)) <= 1, "it fits a phone");
  await guest.getByTestId("erasure-order").fill(orderNumber);
  await guest.getByTestId("erasure-phone").fill("07700000001");
  await guest.getByTestId("erasure-send").click();
  await guest.getByRole("alert").getByText("لم نجد طلباً").waitFor();
  await guest.getByTestId("erasure-phone").fill(`0776${digits}`);
  await guest.getByTestId("erasure-send").click();
  await guest.getByTestId("erasure-sent").waitFor();
  const inSight = await guest.getByTestId("erasure-sent").evaluate(async (said) => {
    await new Promise((done) => setTimeout(done, 700)); // the page settles where it scrolled to
    const { left, top, width, height } = said.getBoundingClientRect();
    return said.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  assert.ok(inSight, "the answer is before his eyes, not behind the bar");

  // ── 3. the merchant answers ──────────────────────────────────────────────
  await merchant.goto(`${desk}/settings/privacy`);
  const line = merchant.getByTestId("privacy-customer");
  await line.getByText(NAME).waitFor();
  await merchant.getByTestId("request-erase").click();
  const sheet = merchant.getByTestId("erase-sheet");
  for (const said of ["تُمحى", "تبقى", "أرقام الطلبات ومبالغها", "لا يمكن التراجع"])
    await sheet.getByText(said).first().waitFor();
  assert.ok((await wide(merchant)) <= 1, "it fits a phone");
  await sheet.getByRole("button", { name: "رجوع" }).click();
  await sheet.waitFor({ state: "detached" });
  const names = () => prisma.customer.count({ where: { ...inStore, fullName: NAME } });
  assert.equal(await names(), 1, "«رجوع» deletes nothing");
  await merchant.getByTestId("request-erase").click();
  await merchant.getByTestId("erase-confirm").click();
  await merchant.getByTestId("privacy-none").waitFor();
  assert.equal(await names(), 0);
  const kept = await prisma.storeOrder.findUniqueOrThrow({ where: { id: orderId } });
  assert.equal(kept.totalIqd, 14000, "the order and its money stay");

  // ── 4. the terms ─────────────────────────────────────────────────────────
  await guest.getByTestId("footer-terms-link").click();
  await guest.getByText("طبيعة الخدمة").waitFor();
  assert.doesNotMatch(await guest.locator("body").innerText(), /\[[^\]]*\]/);

  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "customer-privacy-browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
