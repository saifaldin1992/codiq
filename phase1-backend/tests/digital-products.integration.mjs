/**
 * Digital products (approved 2026-12-15) — sold like any product, handed over with no shipment:
 *
 *   1. the merchant makes a product digital: «codes» (one uploaded code per unit; uploading adds
 *      stock, a repeated code is skipped) or «content» (the same text for every buyer, required);
 *      a product with several options cannot be digital; a digital product ships free;
 *   2. nothing is shown before the money is in: a cash order shows the buyer nothing;
 *   3. the merchant confirming he was paid hands the codes over — once, however often he presses;
 *      the buyer sees them on the order, nobody else does, and the mail carries a link, not codes;
 *   4. completing an order (cash collected) hands a content product over by itself, and stock
 *      falls only at completion, as for any product;
 *   5. cancelling an order whose codes were already handed over does not give them back to sale.
 *
 * Run: pnpm digital-products:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { registerTestShopper } from "./helpers/market-shopper.mjs";
import { closeCodes, openCodes } from "./helpers/codes-switch.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";

const testId = `dig-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "digital-products-test-secret-only-not-for-production"
);

try {
  await openCodes(prisma);
  const phone = `+96477${String(Date.now()).slice(-8)}`;
  const password = "DigitalProductsPass!2026";
  const merchant = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone,
    password,
  });
  const { id: storeId, slug, token } = merchant;
  // A delivery fee the digital order must NOT pay.
  const fee = { storeId, governorate: "Baghdad", amountIqd: 3000, isEnabled: true };
  await prisma.deliveryRate.create({ data: fee });
  const makeProduct = async (sku, name) => {
    const product = await prisma.product.create({
      data: {
        storeId,
        images: pictureIn(storeId),
        sku: `${testId}-${sku}`,
        name,
        priceIqd: 10000,
        isActive: true,
      },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id, isDefault: true },
    });
    return { product, variant };
  };
  const card = await makeProduct("CARD", "بطاقة هدايا");
  const course = await makeProduct("COURSE", "دورة مسجّلة");
  const digital = (productId) => `/merchant/stores/${slug}/catalog/products/${productId}/digital`;

  // 1. making products digital.
  const noContent = await request(digital(course.product.id), {
    method: "PUT",
    token,
    body: { kind: "content" },
  });
  assert.equal(noContent.status, 422, "content needs its text");
  const asCourse = await request(digital(course.product.id), {
    method: "PUT",
    token,
    body: { kind: "content", content: "رابط الدورة: https://example.test/course" },
  });
  assert.equal(asCourse.status, 200, JSON.stringify(asCourse.payload));
  const asCard = await request(digital(card.product.id), {
    method: "PUT",
    token,
    body: { kind: "codes" },
  });
  assert.equal(asCard.status, 200, JSON.stringify(asCard.payload));
  const tagged = await prisma.product.findUniqueOrThrow({ where: { id: card.product.id } });
  assert.ok(tagged.tags.includes("free_delivery"), "a digital product ships free");

  const twoOptions = await makeProduct("TWO", "منتج بخيارين");
  await prisma.productVariant.create({
    data: {
      storeId,
      productId: twoOptions.product.id,
      sku: `${testId}-TWO-2`,
      name: "خيار ثان",
      priceIqd: 10000,
      position: 1,
    },
  });
  const refusedOptions = await request(digital(twoOptions.product.id), {
    method: "PUT",
    token,
    body: { kind: "codes" },
  });
  assert.equal(refusedOptions.status, 422, "a product with options cannot be digital");

  const uploaded = await request(`${digital(card.product.id)}/codes`, {
    method: "POST",
    token,
    body: { codes: ["AAAA-1111", "BBBB-2222", "CCCC-3333", "AAAA-1111", "  "] },
  });
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.payload));
  assert.equal(uploaded.payload.added, 3, "the repeated and the empty line are skipped");
  assert.equal(uploaded.payload.skipped, 2);
  const stock = async (variantId) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stockQuantity;
  assert.equal(await stock(card.variant.id), 3, "uploading the codes is the stock");
  await prisma.productVariant.update({
    where: { id: course.variant.id },
    data: { stockQuantity: 100 },
  });

  // A shopper of the store; a cash order.
  const buyer = storefrontBuyer({
    request,
    prisma,
    base,
    slug,
    testId,
    password: "DigitalShopper!2026",
  });
  const { shopper } = buyer;
  const buy = async (who, line, quantity) => {
    await buyer.add(who, line.product.id, line.variant.id, quantity);
    const placed = await buyer.pay(who);
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order;
  };
  const mine = (who, orderId) =>
    request(`/store/${slug}/account/orders/${orderId}/digital`, { token: who.token });

  // 2. a cash order: nothing before the money.
  const first = await shopper(1);
  const order = await buy(first, card, 2);
  assert.equal(order.deliveryFeeIqd ?? 0, 0, "a digital-only order pays no delivery");

  // ق-318: a cart that is all digital asks no address — nothing travels, so there is nowhere to go.
  const addressless = await shopper(4);
  await buyer.add(addressless, card.product.id, card.variant.id, 1);
  const noAddress = await buyer.pay(addressless, { addressId: undefined });
  assert.equal(noAddress.status, 201, JSON.stringify(noAddress.payload));
  const stored = await prisma.storeOrder.findUniqueOrThrow({
    where: { id: noAddress.payload.order.id },
  });
  assert.equal(stored.shippingGovernorate, null, "no governorate on a digital-only order");
  assert.equal(stored.shippingAddressLine1, null, "no address on a digital-only order");
  assert.equal(stored.deliveryFeeIqd, 0);
  // One thing that travels brings the address back.
  const book = await makeProduct("BOOK", "كتاب مطبوع");
  await buyer.add(addressless, card.product.id, card.variant.id, 1);
  await buyer.add(addressless, book.product.id, book.variant.id, 1);
  const mixed = await buyer.pay(addressless, { addressId: undefined });
  assert.equal(mixed.status, 400, "a cart with a physical line still needs an address");
  assert.equal(mixed.payload.error.code, "INVALID_ADDRESS");
  let seen = await mine(first, order.id);
  assert.equal(seen.status, 200, JSON.stringify(seen.payload));
  assert.deepEqual(seen.payload.items, [], "nothing is shown before the money is in");

  // 3. the merchant confirms the payment: two codes, once.
  const merchantView = async () =>
    (await request(`/merchant/stores/${slug}/orders/${order.id}/digital`, { token })).payload;
  assert.deepEqual([(await merchantView()).owed, (await merchantView()).items.length], [2, 0]);
  const deliver = () =>
    request(`/merchant/stores/${slug}/orders/${order.id}/digital/deliver`, {
      method: "POST",
      token,
    });
  const handed = await deliver();
  assert.equal(handed.status, 200, JSON.stringify(handed.payload));
  assert.equal(handed.payload.delivered, 2);
  assert.equal((await deliver()).payload.delivered, 0, "pressing again hands nothing more");
  assert.deepEqual([(await merchantView()).owed, (await merchantView()).items.length], [0, 2]);
  seen = await mine(first, order.id);
  const codes = seen.payload.items.map((item) => item.payload).sort();
  assert.deepEqual(codes, ["AAAA-1111", "BBBB-2222"], "the oldest codes, one per unit");
  const stranger = await shopper(2);
  assert.equal((await mine(stranger, order.id)).status, 404, "nobody else sees them");
  // The same codes on the market's order page, for the market shopper the store customer is.
  const marketOf = async (phoneTail) => {
    const browser = cookieBrowser(base);
    const made = await registerTestShopper(browser.request, prisma, `077${phoneTail}`);
    return { browser, id: made.shopper.id };
  };
  const tail = String(Date.now()).slice(-7);
  const owner = await marketOf(`1${tail}`);
  const { customerId } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
  await prisma.customer.update({ where: { id: customerId }, data: { shopperId: owner.id } });
  const onMarket = (who) => who.browser.request(`/market/orders/${order.id}/digital`);
  const marketSeen = await onMarket(owner);
  assert.equal(marketSeen.status, 200, JSON.stringify(marketSeen.payload));
  assert.deepEqual(marketSeen.payload.items.map((item) => item.payload).sort(), codes);
  const marketStranger = await marketOf(`2${tail}`);
  assert.equal((await onMarket(marketStranger)).status, 404, "another shopper sees nothing");
  const mail = await prisma.notificationOutbox.findFirst({
    where: { storeId, eventType: "order.digital_delivered" },
  });
  assert.ok(mail, "the buyer is told by mail");
  assert.ok(!JSON.stringify(mail.payload).includes("AAAA-1111"), "the mail carries no code");
  process.env.CODIQ_PUBLIC_BASE_URL ??= "https://codiq.test";
  const { renderMessage } = await import("../src/notifications/outbox/render.ts");
  const rendered = renderMessage(mail);
  assert.match(rendered.subject, /الرقميّة/, "the mail says what is ready");
  assert.ok(rendered.body.includes(`/account/orders/${order.id}`), "and links the order");
  assert.equal(await stock(card.variant.id), 3, "stock falls at completion, not before");

  // 4. a content product, completed: handed over by itself; stock falls by one.
  const courseOrder = await buy(stranger, course, 1);
  let version = (await prisma.storeOrder.findUniqueOrThrow({ where: { id: courseOrder.id } }))
    .version;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const moved = await request(`/merchant/stores/${slug}/orders/${courseOrder.id}/status`, {
      method: "POST",
      token,
      body: { toStatus, expectedVersion: version },
    });
    assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
    version = moved.payload.order.version;
  }
  const courseSeen = await mine(stranger, courseOrder.id);
  assert.deepEqual(
    courseSeen.payload.items.map((item) => item.payload),
    ["رابط الدورة: https://example.test/course"]
  );
  assert.equal(await stock(course.variant.id), 99);

  // 5. cancelling after the hand-over: the codes are gone for good, and so is their stock.
  const cancelled = await request(`/merchant/stores/${slug}/orders/${order.id}/status`, {
    method: "POST",
    token,
    body: {
      toStatus: "cancelled",
      expectedVersion: (await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } }))
        .version,
    },
  });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.payload));
  assert.equal(await stock(card.variant.id), 1, "only the one code never handed over is left");
  const summary = await request(digital(card.product.id), { token });
  assert.deepEqual(summary.payload.digital.codes, { available: 1, delivered: 2 });
  // ق-318 on the market too: a card alone asks no address there either.
  const at = new Date();
  await prisma.store.update({
    where: { id: storeId },
    data: { marketStatus: "listed", marketStatusAt: at, marketListedAt: at },
  });
  const more = await request(`${digital(card.product.id)}/codes`, {
    method: "POST",
    token,
    body: { codes: [`DDDD-${tail}`, `EEEE-${tail}`] },
  });
  assert.equal(more.status, 201, JSON.stringify(more.payload));
  const inMarket = await owner.browser.request("/market/cart/items", {
    method: "POST",
    body: { productId: card.product.id, variantId: card.variant.id, quantity: 1 },
  });
  assert.equal(inMarket.status, 200, JSON.stringify(inMarket.payload));
  const marketSummary = (await owner.browser.request(`/market/checkout/${slug}`)).payload;
  assert.equal(marketSummary.digitalOnly, true, JSON.stringify(marketSummary));
  assert.equal(marketSummary.delivery.available, true, "nothing to deliver, nothing missing");
  const marketPlaced = await owner.browser.request(`/market/checkout/${slug}`, {
    method: "POST",
    body: { paymentMethodCode: "cod" },
    headers: { "idempotency-key": `digital-market-${tail}` },
  });
  assert.equal(marketPlaced.status, 201, JSON.stringify(marketPlaced.payload));
  const marketOrder = await prisma.storeOrder.findUniqueOrThrow({
    where: { id: marketPlaced.payload.order.id },
  });
  assert.equal(marketOrder.deliveryFeeIqd, 0, "and no fee");

  console.log("digital products: codes and content, paid-only hand-over, stock — passed");
} finally {
  await closeCodes(prisma);
  server.close();
  await prisma.$disconnect();
}
