/**
 * ق-525 — «استلام من المتجر», from the merchant's switch to his order page, on phones.
 *
 *   1. The merchant cannot switch it on without a place; «موقعي الحاليّ» fills it, and it saves.
 *   2. The shopper sees no choice before that. After it he picks «استلام من المتجر»: no address is
 *      asked, the shop's place is shown, the fee is gone, and the review says where he goes.
 *   3. The merchant sees the order marked in his list and on its page, and nothing about a courier.
 *   4. Ready, it is «جاهز للاستلام» to him and to the shopper who tracks it.
 *   5. Signed in, the shopper types who comes: two boxes, and no address.
 *
 * Run: pnpm pickup:browser
 */
import assert from "node:assert/strict";
import { devices } from "playwright";
import { merchantOnPhone } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `pick${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3391, dbUrl });
const { createStoreFoundation } = await import("../src/services/store-bootstrap.service.ts");
const SHOTS = process.env.SHOTS;
const SELF = "استلام من المتجر";
const READY = "جاهز للاستلام";

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const openStore = (data) => createStoreFoundation(data);
  const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, { runId, openStore });
  const { store, page } = opened;
  browser = opened.browser;
  page.setDefaultTimeout(12_000);
  const shot = (on, name) =>
    SHOTS ? on.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null;
  await prisma.deliveryRate.updateMany({
    where: { storeId: store.id },
    data: { isEnabled: true, amountIqd: 4000 },
  });
  const lamp = await prisma.product.create({
    data: { storeId: store.id, sku: "PICK-1", name: "مصباح", priceIqd: 10000, stockQuantity: 20 },
  });
  const newShopper = async () => {
    const his = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
    his.setDefaultTimeout(12_000);
    his.on("pageerror", (error) => opened.errors.push(String(error)));
    return his;
  };
  const shop = `/store/${runId}`;
  const toCheckout = async (buyer) => {
    const added = await buyer.request.post(`${base}/api${shop}/cart/items`, {
      headers: { origin: base },
      data: { productId: lamp.id, quantity: 1 },
    });
    assert.equal(added.status(), 200, await added.text());
    await buyer.goto(`${base}${shop}/checkout`);
    await buyer.getByTestId("checkout-submit").waitFor();
  };

  // ── 1. the merchant's switch ─────────────────────────────────────────────
  const early = await newShopper();
  await toCheckout(early);
  await early.getByTestId("checkout-governorate").waitFor();
  assert.equal(await early.getByTestId("checkout-fulfilment").count(), 0, "not offered yet");
  await page.context().grantPermissions(["geolocation"], { origin: base });
  await page.context().setGeolocation({ latitude: 33.31, longitude: 44.42 });
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/settings/shipping`);
  const said = page.getByTestId("pickup-set-said");
  await page.getByTestId("pickup-set-on").check();
  await page.getByTestId("pickup-set-save").click();
  await said.getByText("حدّد موقع المحل أوّلاً").waitFor();
  await page.getByRole("button", { name: "موقعي الحاليّ" }).click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="pickup-set-latitude"]')?.value === "33.310000"
  );
  await page.getByTestId("pickup-set-address").fill("الكرادة، شارع ٦٢");
  await page.getByTestId("pickup-set-save").click();
  await said.getByText("صار الزبون يستطيع").waitFor();
  await shot(page, "pickup-set");

  // ── 2. a guest picks it ──────────────────────────────────────────────────
  // Another shopper: a browser keeps the store's public settings for a few seconds.
  const buyer = await newShopper();
  await toCheckout(buyer);
  await buyer.getByTestId("checkout-pickup").click();
  assert.equal(await buyer.getByTestId("checkout-governorate").count(), 0, "no address asked");
  const where = buyer.getByTestId("pickup-place");
  await where.getByText("الكرادة، شارع ٦٢").waitFor();
  assert.match(await where.getByRole("link").getAttribute("href"), /mlat=33\.31&mlon=44\.42/);
  await buyer.getByText("تدفع نقداً في المتجر").waitFor();
  await buyer.getByTestId("guest-name").fill("زينب علي");
  const phone = `0771${String(Date.now()).slice(-7)}`;
  await buyer.getByTestId("guest-phone").fill(phone);
  await shot(buyer, "pickup-checkout");
  await buyer.getByTestId("checkout-submit").click();
  const review = buyer.getByTestId("order-review");
  await review.getByText("تستلمه من المتجر، الكرادة، شارع ٦٢").waitFor();
  if (SHOTS) await buyer.waitForTimeout(500);
  if (SHOTS) await buyer.screenshot({ path: `${SHOTS}/pickup-review.png` });
  await buyer.getByTestId("order-review-confirm").click();
  await buyer.waitForURL((url) => !url.pathname.endsWith("/checkout"));
  const order = await prisma.storeOrder.findFirstOrThrow({ where: { storeId: store.id } });
  assert.deepEqual([order.fulfilment, order.totalIqd], ["pickup", 10000]);
  await buyer.getByTestId("pickup-place").waitFor();
  await shot(buyer, "pickup-shopper-order");

  // ── 3. the merchant sees it apart ────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders`);
  await page.getByTestId("order-pickup").getByText(SELF).waitFor();
  await shot(page, "pickup-list");
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/${order.id}`);
  await page.getByTestId("order-pickup").getByText(SELF).waitFor();
  await page.getByText("يأتي الزبون ويستلمه من المتجر.").waitFor();
  await shot(page, "pickup-order");

  // ── 4. ready ─────────────────────────────────────────────────────────────
  await prisma.storeOrder.update({ where: { id: order.id }, data: { status: "preparation" } });
  await page.reload();
  await page
    .getByRole("button", { name: new RegExp(READY) })
    .first()
    .waitFor();
  assert.equal(await page.getByText("خرج للتوصيل").count(), 0);
  assert.equal(await page.getByText("قيد التوصيل").count(), 0);
  await prisma.storeOrder.update({ where: { id: order.id }, data: { status: "out_for_delivery" } });
  await page.reload();
  await page.getByText(READY).first().waitFor();
  await shot(page, "pickup-order-ready");
  await buyer.reload();
  await buyer.getByText(READY).first().waitFor();
  assert.equal(await buyer.getByText("خرج للتوصيل").count(), 0);

  // ── 5. signed in: who comes, and no address ──────────────────────────────
  await toCheckout(buyer);
  await buyer.getByTestId("checkout-pickup").click();
  await buyer.getByTestId("pickup-name").fill("أخي أحمد");
  await buyer.getByTestId("pickup-phone").fill(phone);
  await shot(buyer, "pickup-checkout-signed-in");
  await buyer.getByTestId("checkout-submit").click();
  await review.getByText("أخي أحمد").waitFor();
  await buyer.getByTestId("order-review-confirm").click();
  await buyer.waitForURL((url) => !url.pathname.endsWith("/checkout"));
  const second = await prisma.storeOrder.findFirstOrThrow({
    where: { storeId: store.id, NOT: { id: order.id } },
  });
  assert.deepEqual(
    [second.fulfilment, second.customerName, second.deliveryFeeIqd, second.shippingAddressLine1],
    ["pickup", "أخي أحمد", 0, null]
  );
  assert.deepEqual(opened.errors, []);
  console.log(JSON.stringify({ suite: "pickup browser", status: "passed" }));
} finally {
  await browser?.close();
  await killTree(web);
  await prisma.$disconnect();
}
