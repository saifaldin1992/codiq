/**
 * ق-543 — one product, two add-ons, two lines: from the market's cart to the printed paper.
 *
 *   1. the same option with another set of add-ons is a line of its own, at its own price, and the
 *      first one keeps what was chosen for it; the same set again, in any order, grows its line;
 *   2. a line is not changed into a choice another line already holds;
 *   3. the lines of an option take from one stock: in the cart, and at checkout, where the line
 *      the stock does not reach is the one named;
 *   4. the order has a line for each choice with its price and its add-ons, one hold on the stock
 *      for the option, and the paper the store prints names them;
 *   5. a bundle's saving is over both lines of the option, and is the bundle's own;
 *   6. an exchange sends both lines again with their add-ons and holds the stock once.
 *
 * Run: pnpm market:choices
 */
import assert from "node:assert/strict";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";
import { addHomeAddress, registerTestShopper } from "./helpers/market-shopper.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const testId = `mch-${Date.now()}`;
const digits = String(Date.now()).slice(-8);
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "market-choices-test-secret-only-not-for-production"
);

try {
  const { token, ...store } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "m",
    phone: `+96477${digits}`,
    password: "MarketChoices!2026",
  });
  const now = new Date();
  await prisma.store.update({
    where: { id: store.id },
    data: { marketStatus: "listed", marketStatusAt: now, marketListedAt: now },
  });
  await prisma.deliveryRate.create({
    data: { storeId: store.id, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const product = await prisma.product.create({
    data: {
      ...{ storeId: store.id, images: pictureIn(store.id), sku: `${testId}-P` },
      ...{ name: "ساعة يد", priceIqd: 10000, stockQuantity: 5 },
    },
  });
  const extra = (name, priceIqd) =>
    prisma.productAddon.create({
      data: { storeId: store.id, productId: product.id, name, priceIqd },
    });
  const gift = await extra("تغليف هدية", 2000);
  const name = await extra("كتابة اسم", 3000);

  const shopper = cookieBrowser(base);
  const send = async (path, options = {}) => {
    if (options.method) await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    return shopper.request(path, options);
  };
  const phone = `+96478${digits}`;
  await registerTestShopper(send, prisma, phone);
  const home = await addHomeAddress(send, prisma, phone);
  const add = (quantity, addonIds) =>
    send("/market/cart/items", {
      method: "POST",
      body: { productId: product.id, quantity, addonIds },
    });
  const linesOf = (answer) =>
    answer.payload.stores[0].lines.map((line) => [
      line.addons.map((addon) => addon.name).sort(),
      line.quantity,
      line.unitPriceIqd,
      line.problem,
    ]);

  // 1. one with a gift wrap, one plain, then both extras asked for twice in two orders.
  assert.equal((await add(1, [gift.id])).status, 200);
  const two = await add(1, []);
  assert.deepEqual(
    linesOf(two),
    [
      [["تغليف هدية"], 1, 12000, null],
      [[], 1, 10000, null],
    ],
    "the plain one is a line of its own, and the first keeps its gift wrap"
  );
  await add(1, [gift.id, name.id]);
  const cart = await add(1, [name.id, gift.id]);
  assert.deepEqual(linesOf(cart).at(-1), [["تغليف هدية", "كتابة اسم"], 2, 15000, null]);
  const [group] = cart.payload.stores;
  assert.deepEqual([group.lines.length, group.subtotalIqd], [3, 52000]);

  // 2. the plain line cannot be made the gift-wrapped one over again.
  const [wrapped, plain] = group.lines;
  const change = (body) => send(`/market/cart/items/${plain.id}`, { method: "PATCH", body });
  const twice = await change({ addonIds: [gift.id] });
  assert.deepEqual([twice.status, twice.payload.error?.code], [409, "CART_LINE_EXISTS"]);

  // 3. five on the shelf, four in the cart: one more at the most, whichever line asks.
  const refused = [await add(2, []), await add(2, [name.id]), await change({ quantity: 3 })];
  assert.deepEqual(
    refused.map((answer) => [answer.payload.error?.code, answer.payload.error?.available]),
    [
      ["INSUFFICIENT_AVAILABLE_STOCK", 2],
      ["INSUFFICIENT_AVAILABLE_STOCK", 1],
      ["INSUFFICIENT_AVAILABLE_STOCK", 2],
    ],
    "what is left for the line, the option's other lines counted"
  );
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const shelf = (stockQuantity) =>
    prisma.productVariant.update({ where: { id: variant.id }, data: { stockQuantity } });
  const buy = (key) =>
    send(`/market/checkout/${store.slug}`, {
      method: "POST",
      body: { addressId: home.id },
      headers: { "idempotency-key": `${testId}-${key}-0000000000` },
    });
  await shelf(2);
  assert.deepEqual(
    linesOf(await send("/market/cart")).map((line) => line[3]),
    [null, null, "out_of_stock"],
    "the first two are covered, the third is not"
  );
  const short = await buy("short");
  assert.equal(short.payload.error?.code, "INSUFFICIENT_AVAILABLE_STOCK");
  assert.deepEqual(
    short.payload.error.lines.map((line) => [line.requested, line.available]),
    [[2, 0]]
  );
  await shelf(5);

  // 5. two of this option sell together for 17,000 instead of 20,000: twice in four units.
  await prisma.productBundle.create({
    data: {
      storeId: store.id,
      name: "اثنان معاً",
      priceIqd: 17000,
      items: {
        create: [{ variantId: variant.id, quantity: 2, position: 0 }],
      },
    },
  });

  // 4. the order.
  const placed = await buy("order");
  assert.equal(placed.status, 201, JSON.stringify(placed.payload));
  const order = await prisma.storeOrder.findUniqueOrThrow({
    where: { id: placed.payload.order.id },
    include: { items: true, inventoryReservations: true },
  });
  const priced = order.items.map((item) => [
    item.addons.map((addon) => addon.name).sort(),
    ...[item.quantity, item.unitPriceIqd, item.lineTotalIqd, item.discountIqd],
  ]);
  assert.deepEqual(
    priced.sort((a, b) => a[2] - b[2]),
    [
      [[], 1, 10000, 10000, 1500],
      [["تغليف هدية"], 1, 12000, 12000, 1500],
      [["تغليف هدية", "كتابة اسم"], 2, 15000, 30000, 3000],
    ],
    "a line for each choice, at its price"
  );
  assert.deepEqual([order.subtotalIqd, order.discountIqd], [52000, 6000]);
  assert.deepEqual(
    order.inventoryReservations.map((row) => [row.variantId, row.quantity, row.status]),
    [[variant.id, 4, "active"]],
    "one hold for the option, of all its units"
  );
  assert.deepEqual((await send("/market/cart")).payload.stores, [], "bought, they leave the cart");
  assert.ok(wrapped.id !== plain.id);

  const sheet = await request(`/merchant/stores/${store.slug}/orders/print/sheet?ids=${order.id}`, {
    token,
  });
  assert.equal(sheet.status, 200, JSON.stringify(sheet.payload));
  assert.deepEqual(
    sheet.payload.orders[0].items
      .map((item) =>
        (item.addons ?? [])
          .map((addon) => addon.name)
          .sort()
          .join("، ")
      )
      .sort(),
    ["", "تغليف هدية", "تغليف هدية، كتابة اسم"],
    "the paper names what each line is packed with"
  );

  // 6. delivered, then exchanged.
  await shelf(10);
  let version = order.version;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const moved = await request(`/merchant/stores/${store.slug}/orders/${order.id}/status`, {
      method: "POST",
      token,
      body: { toStatus, expectedVersion: version },
    });
    assert.equal(moved.status, 200, `${toStatus}: ${JSON.stringify(moved.payload)}`);
    version = moved.payload.order.version;
  }
  const { stockQuantity } = await prisma.productVariant.findUniqueOrThrow({
    where: { id: variant.id },
  });
  assert.equal(stockQuantity, 6, "four units left the shelf");
  const asked = await send(`/market/orders/${order.id}/return`, {
    method: "POST",
    body: { reasonCode: "damaged", kind: "exchange" },
  });
  assert.equal(asked.status, 201, JSON.stringify(asked.payload));
  const { id: returnId } = await prisma.returnRequest.findFirstOrThrow({
    where: { orderId: order.id },
  });
  const approved = await request(`/merchant/stores/${store.slug}/returns/${returnId}/decision`, {
    method: "POST",
    token,
    body: { approve: true },
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.payload));
  const again = await prisma.storeOrder.findFirstOrThrow({
    where: { storeId: store.id, source: "exchange" },
    include: { items: true, inventoryReservations: true },
  });
  assert.deepEqual(
    [again.items.length, again.items.flatMap((item) => item.addons).length, again.totalIqd],
    [3, 3, 0]
  );
  assert.deepEqual(
    again.inventoryReservations.map((row) => row.quantity),
    [4]
  );
  console.log(JSON.stringify({ status: "PASS", testId }));
} finally {
  await prisma.store.deleteMany({ where: { slug: { startsWith: testId } } }).catch(() => undefined);
  await prisma.$disconnect();
  server.close();
}
