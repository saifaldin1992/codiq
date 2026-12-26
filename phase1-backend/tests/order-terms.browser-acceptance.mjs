/**
 * ق-526 — «شروط الطلب», from the merchant's card to his order page, on phones.
 *
 *   1. Nothing is asked until he says so: no box in the checkout or in the product page's form.
 *   2. He writes the least order and switches the two boxes on; a word for an amount is refused.
 *   3. Under it the cart, the checkout and the form each say how much is left, and none lets the
 *      order through.
 *   4. At it the boxes are there, the order goes, and the second number and the note reach the
 *      merchant's order page, the paper he prints and the shopper's own order.
 *
 * Run: pnpm order-terms:browser
 */
import assert from "node:assert/strict";
import { storeOnPhones } from "./helpers/store-on-phones.mjs";

const runId = `term${Date.now().toString(36)}`;
const world = await storeOnPhones({ runId, port: 3393, feeIqd: 4000 });
const { prisma, base, store, page, shot } = world;
const NOTE = "اتصل قبل الوصول";

try {
  await prisma.store.update({ where: { id: store.id }, data: { productLandingMode: "all" } });
  const lamp = await prisma.product.create({
    data: { storeId: store.id, sku: "TERM-1", name: "مصباح", priceIqd: 10000, stockQuantity: 50 },
  });
  const shop = `${base}/store/${runId}`;
  // Another shopper each time: a browser keeps the store's public settings for a few seconds.
  const shopperWith = async (quantity) => {
    const his = await world.shopper();
    await world.putInCart(his, lamp.id, quantity);
    return his;
  };
  const left = (on, amount) =>
    on.getByTestId("below-minimum").getByText(`بقي ${amount}`).first().waitFor();

  // ── 1. nothing is asked yet ──────────────────────────────────────────────
  const early = await shopperWith(1);
  await early.goto(`${shop}/checkout`);
  await early.getByTestId("checkout-submit").waitFor();
  for (const box of ["checkout-note", "second-phone", "below-minimum"])
    assert.equal(await early.getByTestId(box).count(), 0, `${box} is nowhere`);
  await early.goto(`${shop}/products/${lamp.id}`);
  await early.getByTestId("landing-form").waitFor();
  for (const box of ["landing-note", "landing-secondPhone"])
    assert.equal(await early.getByTestId(box).count(), 0, `${box} is nowhere`);

  // ── 2. the merchant's card ───────────────────────────────────────────────
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/settings/shipping`);
  const said = page.getByTestId("terms-set-said");
  await page.getByTestId("terms-set-minimum").fill("كثير");
  await page.getByTestId("terms-set-save").click();
  await said.getByText("اكتب المبلغ رقماً").waitFor();
  await page.getByTestId("terms-set-minimum").fill("٣٠٠٠٠");
  await page.getByTestId("terms-set-askSecondPhone").check();
  await page.getByTestId("terms-set-askOrderNote").check();
  await page.getByTestId("terms-set-save").click();
  await said.getByText("حُفظت شروط الطلب").waitFor();
  await shot(page, "terms-set");
  const kept = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.deepEqual([kept.minOrderIqd, kept.askSecondPhone, kept.askOrderNote], [30000, true, true]);

  // ── 3. under it ──────────────────────────────────────────────────────────
  const under = await shopperWith(2);
  await under.goto(`${shop}/cart`);
  await left(under, "١٠٬٠٠٠");
  assert.equal(await under.getByTestId("cart-checkout").isDisabled(), true);
  await shot(under, "terms-cart");
  await under.goto(`${shop}/checkout`);
  await left(under, "١٠٬٠٠٠");
  assert.equal(await under.getByTestId("checkout-submit").isDisabled(), true);
  await shot(under, "terms-checkout-under");
  await under.goto(`${shop}/products/${lamp.id}`);
  await left(under.getByTestId("landing-form"), "٢٠٬٠٠٠");
  assert.equal(await under.getByTestId("landing-submit").isDisabled(), true);
  await under.getByTestId("landing-note").waitFor();
  await under.getByTestId("landing-secondPhone").waitFor();
  await shot(under, "terms-form");

  // ── 4. at it ─────────────────────────────────────────────────────────────
  const buyer = await shopperWith(3);
  await buyer.goto(`${shop}/cart`);
  await buyer.getByTestId("cart-checkout").click();
  await buyer.getByTestId("guest-name").fill("زينب علي");
  await buyer.getByTestId("guest-phone").fill(`0771${String(Date.now()).slice(-7)}`);
  await buyer.getByTestId("checkout-governorate").selectOption("Baghdad");
  await buyer.getByLabel("المدينة").fill("بغداد");
  await buyer.getByLabel("العنوان التفصيلي").fill("الكرادة، شارع ٦٢");
  await buyer.getByTestId("second-phone").fill("07801234567");
  await buyer.getByTestId("checkout-note").fill(NOTE);
  assert.equal(await buyer.getByTestId("below-minimum").count(), 0);
  await shot(buyer, "terms-checkout");
  await buyer.getByTestId("checkout-submit").click();
  await buyer.getByTestId("order-review").getByText("07801234567").waitFor();
  await buyer.getByTestId("order-review-confirm").click();
  await buyer.waitForURL((url) => !url.pathname.endsWith("/checkout"));
  const order = await prisma.storeOrder.findFirstOrThrow({ where: { storeId: store.id } });
  assert.deepEqual([order.secondPhone, order.customerNote], ["+9647801234567", NOTE]);
  await buyer.getByTestId("order-delivery").getByText("+9647801234567").waitFor();
  await page.goto(`${base}/merchant/stores/${runId}/dashboard/orders/${order.id}`);
  const second = page.getByTestId("order-second-phone");
  assert.equal(await second.getAttribute("href"), "tel:+9647801234567");
  await page.getByTestId("order-customer-note").getByText(NOTE).waitFor();
  await shot(page, "terms-order");
  await page.getByTestId("order-print-label").click();
  await page
    .getByText(/\+9647801234567/)
    .nth(1)
    .waitFor({ state: "attached" });

  assert.deepEqual(world.errors, []);
  console.log(JSON.stringify({ suite: "order-terms browser", status: "passed" }));
} finally {
  await world.close();
}
