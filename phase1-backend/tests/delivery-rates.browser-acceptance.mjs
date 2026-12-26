/**
 * ق-476 — «أسعار التوصيل» on a new merchant's phone.
 *
 *   1. The first path sends him to his prices; the page says they are suggested, and «اعتمد
 *      الأسعار» settles it: the note goes, and the step with it.
 *   2. A zero is said while it is typed, on its row and above the list, and saved all the same.
 *   3. «طبّق على الكل» warns about a zero before it is pressed, and switches every row on.
 *
 *   4. ق-524 — «توصيل مجاني فوق مبلغ»: he sets it here; his shopper's cart says how much is left,
 *      then that delivery is free, and the checkout, the review and the order agree.
 *
 * Run: pnpm delivery-rates:browser
 */
import assert from "node:assert/strict";
import { devices } from "playwright";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `fees${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3368, dbUrl });
const { createStoreFoundation } = await import("../src/services/store-bootstrap.service.ts");
const SHOTS = process.env.SHOTS;

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const openStore = (data) => createStoreFoundation(data); // as signing up does
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId, openStore });
  const { store, page } = opened;
  browser = opened.browser;
  const shot = (name, options) =>
    SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, ...options }) : null;

  // ── 1. suggested, then his ───────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard`);
  const step = page.getByTestId("onboarding-cta-delivery_enabled");
  await step.waitFor();
  await step.click();
  const suggested = page.getByTestId("delivery-suggested");
  const enabled = page.getByTestId("delivery-enabled-count");
  await suggested.waitFor();
  await enabled.filter({ hasText: "١٩ من ١٩" }).waitFor();
  assert.equal(await page.getByText("مقترح", { exact: true }).count(), 19);
  assert.equal(await page.getByTestId("delivery-amount-Halabja").inputValue(), "5000");
  assert.equal(await page.getByTestId("delivery-free-count").count(), 0);
  await shot("fees-suggested");
  await page.getByTestId("delivery-accept").click();
  await page.getByTestId("delivery-notice").waitFor();
  await suggested.waitFor({ state: "detached" });
  assert.equal(await page.getByText("مقترح", { exact: true }).count(), 0);

  // ── 2. a zero is never silent ────────────────────────────────────────────
  const baghdad = page.getByTestId("delivery-amount-Baghdad");
  await baghdad.fill("0");
  await page.getByTestId("delivery-free-Baghdad").waitFor();
  await baghdad.press("Enter");
  await page.getByTestId("delivery-free-count").getByText("صفر في ١").waitFor();
  await page.getByTestId("delivery-rate-Baghdad").scrollIntoViewIfNeeded();
  await shot("fees-zero");
  await page.getByTestId("delivery-toggle-Baghdad").click();
  await page.getByTestId("delivery-free-count").waitFor({ state: "detached" });
  await enabled.filter({ hasText: "١٨ من ١٩" }).waitFor();

  // ── 3. one price for all ─────────────────────────────────────────────────
  const all = page.getByTestId("delivery-all-amount");
  await all.fill("0");
  await page.getByTestId("delivery-all-free").waitFor();
  await all.fill("4000");
  await page.getByTestId("delivery-all-free").waitFor({ state: "detached" });
  await all.press("Enter");
  await enabled.filter({ hasText: "١٩ من ١٩" }).waitFor();
  assert.equal(await baghdad.inputValue(), "4000");
  await shot("fees-page", { fullPage: true });
  const kept = await prisma.deliveryRate.count({
    where: { storeId: store.id, isEnabled: true, amountIqd: 4000, isSuggested: false },
  });
  assert.equal(kept, 19);

  // ── 4. free over an amount, from his screen to his shopper's order ───────
  const amount = page.getByTestId("free-from-amount");
  await amount.fill("٣٠٠٠٠");
  await amount.press("Enter");
  await page.getByTestId("free-from-said").getByText("٣٠٬٠٠٠").waitFor();
  await page.getByTestId("free-from").scrollIntoViewIfNeeded();
  await shot("free-from");
  const lamp = await prisma.product.create({
    data: { storeId: store.id, sku: "FREE-1", name: "مصباح", priceIqd: 10000, stockQuantity: 20 },
  });
  const buyer = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
  buyer.on("pageerror", (error) => opened.errors.push(String(error)));
  const shop = `/store/${runId}`;
  const added = await buyer.request.post(`${base}/api${shop}/cart/items`, {
    headers: { origin: base },
    data: { productId: lamp.id, quantity: 2 },
  });
  assert.equal(added.status(), 200, await added.text());
  await buyer.goto(`${base}${shop}/cart`);
  const left = buyer.getByTestId("free-delivery-left");
  await left.getByText("بقي ١٠٬٠٠٠").waitFor();
  await left.scrollIntoViewIfNeeded();
  if (SHOTS) await buyer.screenshot({ path: `${SHOTS}/free-cart-left.png` });
  await buyer.getByRole("button", { name: "زيادة الكمية" }).click();
  await left.getByText("التوصيل مجاني").waitFor();
  await buyer.getByTestId("cart-delivery").getByText("مجاني").waitFor();
  if (SHOTS) await buyer.screenshot({ path: `${SHOTS}/free-cart-reached.png` });
  await buyer.getByRole("button", { name: "إنقاص الكمية" }).click();
  await left.getByText("بقي ١٠٬٠٠٠").waitFor();
  await buyer.getByTestId("cart-checkout").click();
  await buyer.getByTestId("guest-name").fill("زبون الكرادة");
  await buyer.getByTestId("guest-phone").fill(`0771${String(Date.now()).slice(-7)}`);
  await buyer.getByTestId("checkout-governorate").selectOption("Baghdad");
  await buyer.getByLabel("المدينة").fill("بغداد");
  await buyer.getByLabel("العنوان التفصيلي").fill("شارع ٦٢");
  await buyer.getByText("٢٤٬٠٠٠").first().waitFor();
  await left.scrollIntoViewIfNeeded();
  if (SHOTS) await buyer.screenshot({ path: `${SHOTS}/free-checkout-left.png` });
  await buyer.goBack();
  await buyer.getByRole("button", { name: "زيادة الكمية" }).click();
  await left.getByText("التوصيل مجاني").waitFor();
  await buyer.getByTestId("cart-checkout").click();
  await buyer.getByTestId("guest-name").fill("زبون الكرادة");
  await buyer.getByTestId("guest-phone").fill(`0771${String(Date.now()).slice(-7)}`);
  await buyer.getByTestId("checkout-governorate").selectOption("Baghdad");
  await buyer.getByLabel("المدينة").fill("بغداد");
  await buyer.getByLabel("العنوان التفصيلي").fill("شارع ٦٢");
  await buyer.getByTestId("checkout-submit").click();
  await buyer.getByTestId("order-review").getByText("٣٠٬٠٠٠").first().waitFor();
  if (SHOTS) await buyer.screenshot({ path: `${SHOTS}/free-review.png` });
  await buyer.getByTestId("order-review-confirm").click();
  await buyer.waitForURL((url) => !url.pathname.endsWith("/checkout"));
  const order = await prisma.storeOrder.findFirstOrThrow({ where: { storeId: store.id } });
  assert.deepEqual([order.subtotalIqd, order.deliveryFeeIqd, order.totalIqd], [30000, 0, 30000]);
  await page.getByTestId("free-from-stop").click();
  await page.getByTestId("free-from-said").getByText("أُوقف").waitFor();
  const { freeDeliveryFromIqd } = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.equal(freeDeliveryFromIqd, null);

  await page.goto(`${base}/merchant/stores/${runId}/dashboard`);
  await page.getByTestId("onboarding-step-delivery_enabled").waitFor();
  assert.equal(await step.count(), 0, "the step is done");
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "delivery-rates browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
