/**
 * ق-426 — the codes of a «codes» product:
 *
 *   1. selling them is closed until the platform opens it: no product becomes one, no code is
 *      uploaded, no order takes one; what was sold before is still delivered;
 *   2. the database keeps no code readable, and still knows a repeated one;
 *   3. the product's stock is its codes: no typed number, no second option, no till sale;
 *   4. two hand-overs of one order at once hand it over once; two orders at once get a code each;
 *   5. a code promised to a waiting order is not removed, and the kind does not change under one;
 *   6. an order short of codes does not complete; a returned one adds nothing to stock;
 *   6b. ق-432: an order takes only codes that exist, whatever number stands on the product: from the
 *      shop, the market's own checkout and by hand; the last two codes go one to each of two orders;
 *   6c. an order paid for and short of codes stands in «بحاجة لإجراء» whatever its status is, its
 *      merchant is told once, and it leaves when the codes are handed over;
 *   7. an order that has received its codes does not lose its reservation to the clock, and one
 *      that lost it does not take a code another order waits for.
 *
 * Run: pnpm digital-codes:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";
import { closeCodes, openCodes } from "./helpers/codes-switch.mjs";

const testId = `codes-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "digital-codes-test-secret-only-not-for-production"
);

try {
  await closeCodes(prisma);
  const {
    id: storeId,
    slug,
    token,
  } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "DigitalCodesPass!2026",
  });
  const store = `/merchant/stores/${slug}`;
  const call = (path, method, body) => request(`${store}${path}`, { method, token, body });
  const refused = (answer, status, code, why) => {
    assert.equal(answer.status, status, `${why}: ${JSON.stringify(answer.payload)}`);
    assert.equal(answer.payload.error.code, code, why);
  };
  const makeProduct = async (sku, name) => {
    const product = await prisma.product.create({
      data: { storeId, sku: `${testId}-${sku}`, name, priceIqd: 10000, isActive: true },
    });
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { productId: product.id, isDefault: true },
    });
    return { product, variant, digital: `/catalog/products/${product.id}/digital` };
  };
  const card = await makeProduct("CARD", "بطاقة شحن");
  const asCodes = () => call(card.digital, "PUT", { kind: "codes" });
  const upload = (codes, to = card) => call(`${to.digital}/codes`, "POST", { codes });
  const summary = async (of = card) => (await call(of.digital, "GET")).payload.digital;
  const stock = async (of = card) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id: of.variant.id } })).stockQuantity;

  // 1. closed.
  refused(await asCodes(), 409, "DIGITAL_CODES_CLOSED", "no product sells codes while closed");
  assert.equal((await summary()).codesOpen, false, "the merchant's screen knows");
  await openCodes(prisma);
  assert.equal((await asCodes()).status, 200);
  assert.equal((await summary()).codesOpen, true);

  // 2. sealed at rest, and a repeat is known.
  const names = ["ALPHA-1", "BRAVO-2", "CHARLIE-3", "DELTA-4", "ECHO-5", "FOX-6"];
  assert.equal((await upload(names)).payload.added, 6);
  const again = await upload(["ALPHA-1", "GOLF-7"]);
  assert.deepEqual([again.payload.added, again.payload.skipped], [1, 1], "a repeat is skipped");
  const readable = async () => {
    const rows = await prisma.$queryRaw`
      SELECT c::text AS row FROM digital_codes c WHERE store_id = ${storeId}::uuid
      UNION ALL
      SELECT d::text FROM digital_deliveries d WHERE store_id = ${storeId}::uuid`;
    return rows.filter(({ row }) => [...names, "GOLF-7"].some((code) => row.includes(code)));
  };
  assert.deepEqual(await readable(), [], "no code is readable in the database");
  assert.ok(
    (await summary()).latestCodes.some((row) => row.code === "ALPHA-1"),
    "the merchant reads his own"
  );
  assert.equal(await stock(), 7);

  // 3. the stock is the codes.
  const typed = await call(`/catalog/products/${card.product.id}/inventory`, "POST", {
    stockQuantity: 50,
    reason: "جرد",
  });
  refused(typed, 422, "STOCK_IS_ITS_CODES", "a number typed over the codes");
  const option = await call(`/catalog/products/${card.product.id}/variants`, "POST", {
    sku: `${testId}-CARD-2`,
    name: "خيار",
    priceIqd: 1000,
  });
  refused(option, 422, "DIGITAL_PRODUCT_HAS_OPTIONS", "a second option");
  const device = await call("/pos/devices", "POST", { label: "كاشير" });
  assert.equal(device.status, 201, JSON.stringify(device.payload));
  const sale = await call("/pos/tickets", "POST", {
    deviceId: device.payload.device.id,
    ticketId: randomUUID(),
    lines: [{ variantId: card.variant.id, quantity: 1, unitPriceIqd: 10000 }],
    discountIqd: 0,
    totalIqd: 10000,
    deviceReportedAt: new Date().toISOString(),
  });
  refused(sale, 422, "VARIANT_NOT_FOUND", "the till sells no codes");
  const found = await call(`/pos/products?q=${encodeURIComponent("بطاقة")}`, "GET");
  assert.deepEqual(found.payload.products, [], "and does not list them");
  assert.equal(await stock(), 7);

  // 4. once, whoever presses and however many at a time.
  const buyer = storefrontBuyer({
    request,
    prisma,
    base,
    slug,
    testId,
    password: "DigitalCodesShopper!2026",
  });
  const buy = async (n, line, quantity) => {
    const who = await buyer.shopper(n);
    await buyer.add(who, line.product.id, line.variant.id, quantity);
    const placed = await buyer.pay(who);
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order.id;
  };
  const deliver = (orderId) => call(`/orders/${orderId}/digital/deliver`, "POST");
  const received = async (orderId) =>
    (await call(`/orders/${orderId}/digital`, "GET")).payload.items.map((item) => item.payload);
  const move = async (orderId, toStatus) => {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: orderId } });
    const reason = toStatus === "returned" ? { returnReason: "other" } : {};
    return call(`/orders/${orderId}/status`, "POST", {
      toStatus,
      expectedVersion: version,
      ...reason,
    });
  };
  const walk = async (orderId, ...steps) => {
    for (const step of steps) {
      const moved = await move(orderId, step);
      assert.equal(moved.status, 200, `${step}: ${JSON.stringify(moved.payload)}`);
    }
  };
  const first = await buy(1, card, 2);
  const presses = await Promise.all([1, 2, 3].map(() => deliver(first)));
  assert.equal(
    presses.reduce((sum, press) => sum + press.payload.delivered, 0),
    2,
    "three presses at once hand over what was bought"
  );
  assert.deepEqual((await received(first)).sort(), ["ALPHA-1", "BRAVO-2"]);
  const pair = [await buy(2, card, 1), await buy(3, card, 1)];
  await Promise.all(pair.map(deliver));
  const pairCodes = await Promise.all(pair.map(received));
  assert.deepEqual(
    pairCodes.map((codes) => codes.length),
    [1, 1],
    "one code each"
  );
  assert.notEqual(pairCodes[0][0], pairCodes[1][0], "and not the same one");
  assert.deepEqual(await readable(), [], "nor is a delivered code readable");
  assert.equal(await stock(), 7, "the orders are still open");

  // 5. what an order waits for stays.
  const waiting = await buy(4, card, 3); // three are left, and all three are his
  const [left] = (await summary()).latestCodes;
  refused(
    await call(`${card.digital}/codes/${left.id}`, "DELETE"),
    409,
    "DIGITAL_CODE_PROMISED",
    "a promised code"
  );
  refused(
    await call(card.digital, "PUT", { kind: null }),
    409,
    "PRODUCT_HAS_OPEN_ORDERS",
    "the kind under an open order"
  );

  // 6. completed, returned, short.
  await walk(pair[0], "processing", "preparation", "out_for_delivery", "completed");
  assert.equal(await stock(), 6, "a completed order takes its codes out of stock");
  await walk(pair[0], "returned");
  assert.equal(await stock(), 6, "a return brings no code back");
  assert.equal(
    await prisma.inventoryReservation.count({
      where: { orderId: pair[0], returnDisposition: { not: "not_returned" } },
    }),
    0,
    "and leaves nothing to inspect"
  );
  assert.equal((await deliver(pair[0])).status, 409, "a returned order receives nothing");
  await walk(first, "cancelled");
  assert.equal(await stock(), 4, "codes handed to a cancelled order are gone");
  await walk(waiting, "processing", "preparation", "out_for_delivery");
  await prisma.digitalCode.delete({ where: { id: left.id } });
  const short = await move(waiting, "completed");
  refused(short, 422, "INSUFFICIENT_AVAILABLE_STOCK", "an order short of a code");
  assert.deepEqual(await received(waiting), [], "and nothing is half handed over");
  assert.equal((await upload(["HOTEL-8"])).status, 201);
  await walk(waiting, "completed");
  assert.equal((await received(waiting)).length, 3);
  assert.equal(await stock(), 1, "the one code inside the order still open");

  // 6b. what is ordered exists.
  const written = await makeProduct("WRITTEN", "بطاقة ألعاب");
  assert.equal((await call(written.digital, "PUT", { kind: "codes" })).status, 200);
  assert.equal((await upload(["WRITTEN-1"], written)).payload.added, 1);
  const writeStock = (quantity) =>
    prisma.productVariant.update({
      where: { id: written.variant.id },
      data: { stockQuantity: quantity },
    });
  const orderOf = async (n, quantity) => {
    const who = await buyer.shopper(n);
    await buyer.add(who, written.product.id, written.variant.id, quantity);
    return who;
  };
  const byPhone = (key, quantity) =>
    call("/manual-orders", "POST", {
      idempotencyKey: `${testId}-${key}-by-hand`,
      customer: { fullName: "زبون بالهاتف", phone: `0770${String(Date.now()).slice(-7)}` },
      address: { governorate: "بغداد", city: "الكرادة", line1: "شارع ٦٢" },
      items: [{ variantId: written.variant.id, quantity }],
    });
  await writeStock(5);
  const greedy = await orderOf(20, 3);
  refused(await buyer.pay(greedy), 422, "INSUFFICIENT_AVAILABLE_STOCK", "three of one code");
  await writeStock(5);
  refused(await byPhone("three", 3), 422, "MANUAL_ORDER_LINES_REFUSED", "nor by hand");
  await prisma.product.update({ where: { id: written.product.id }, data: { isPreorder: true } });
  refused(await buyer.pay(greedy), 422, "INSUFFICIENT_AVAILABLE_STOCK", "nor ahead of the codes");
  await prisma.product.update({ where: { id: written.product.id }, data: { isPreorder: false } });
  const ahead = await call(`/market-catalog/products/${written.product.id}`, "PUT", {
    marketCategoryId: null,
    compareAtPriceIqd: null,
    condition: "new",
    tags: [],
    specs: [],
    isPreorder: true,
    preorderReleaseOn: null,
    preorderShipsBy: null,
    maxPerOrder: null,
  });
  refused(ahead, 422, "CODES_NOT_PREORDER", "a codes product is not a pre-order");
  assert.equal((await upload(["WRITTEN-2"], written)).payload.added, 1);
  await writeStock(5);
  const two = [await orderOf(21, 1), await orderOf(22, 1), await orderOf(23, 1)];
  const placed = await Promise.all(two.map((who) => buyer.pay(who)));
  const made = placed.filter((answer) => answer.status === 201);
  assert.equal(made.length, 2, "two codes, two orders — the third is refused");
  const theirs = made.map((answer) => answer.payload.order.id);
  await Promise.all(theirs.map(deliver));
  assert.deepEqual(
    (await Promise.all(theirs.map(received))).flat().sort(),
    ["WRITTEN-1", "WRITTEN-2"],
    "a code each"
  );

  // 6c. paid for and short.
  assert.equal((await upload(["OWED-1"], written)).payload.added, 1);
  const paidShort = await orderOf(24, 1);
  const paid = await buyer.pay(paidShort);
  assert.equal(paid.status, 201, JSON.stringify(paid.payload));
  const shortId = paid.payload.order.id;
  await prisma.digitalCode.deleteMany({
    where: { productId: written.product.id, status: "available" },
  });
  await walk(shortId, "processing", "preparation");
  const toAct = async () => (await call("/attention", "GET")).payload.counts.orders;
  const owedList = async () =>
    (await call("/orders?status=codes-owed", "GET")).payload.orders.map((row) => row.id);
  const tabs = async () => (await call("/order-status-counts", "GET")).payload.counts["codes-owed"];
  const exported = async () => {
    const query = "status=new,processing,codes-owed";
    const url = `${base}${store}/orders/export.csv?${query}`;
    return (await fetch(url, { headers: { authorization: `Bearer ${token}` } })).text();
  };
  const shortNumber = paid.payload.order.orderNumber;
  const before = await toAct();
  assert.equal((await deliver(shortId)).payload.delivered, 0);
  assert.equal((await deliver(shortId)).payload.delivered, 0);
  assert.equal(await toAct(), before + 1, "it waits on the merchant though it is being prepared");
  assert.deepEqual([await owedList(), await tabs()], [[shortId], 1]);
  assert.ok((await exported()).includes(shortNumber), "in the exported list too");
  const told = await prisma.notificationOutbox.findMany({
    where: { storeId, eventType: "order.codes_owed" },
  });
  assert.deepEqual(
    told.map((mail) => [mail.orderId, mail.recipientKind, mail.payload.short]),
    [[shortId, "merchant", 1]],
    "told once"
  );
  assert.equal((await upload(["OWED-2"], written)).payload.added, 1);
  assert.equal((await deliver(shortId)).payload.delivered, 1);
  assert.deepEqual([await toAct(), await owedList(), await tabs()], [before, [], 0]);
  refused(
    await call("/orders?status=anything", "GET"),
    422,
    "INVALID_ORDER_STATUS_FILTER",
    "an unknown status"
  );

  // 7. the reservation clock.
  const { releaseExpiredReservations } = await import("../src/services/reservation-expiry-job.ts");
  const expire = async (orderId) => {
    await prisma.$executeRaw`
      UPDATE inventory_reservations
         SET created_at = now() - interval '5 days', expires_at = now() - interval '1 day'
       WHERE order_id = ${orderId}::uuid`;
    await releaseExpiredReservations();
    return (await prisma.inventoryReservation.findFirstOrThrow({ where: { orderId } })).status;
  };
  assert.equal(
    await expire(pair[1]),
    "active",
    "an order that received its codes is not abandoned"
  );
  assert.equal((await upload(["INDIA-9"])).status, 201);
  const lapsed = await buy(5, card, 1);
  assert.equal(await expire(lapsed), "released");
  const next = await buy(6, card, 1);
  assert.equal((await deliver(lapsed)).payload.delivered, 0, "the last code waits for its order");
  assert.equal((await deliver(next)).payload.delivered, 1);

  // 1, again: closed after sales were made.
  assert.equal((await upload(["JULIET-1", "KILO-2"])).status, 201);
  const owed = await buy(7, card, 1);
  const late = await buyer.shopper(8);
  await buyer.add(late, card.product.id, card.variant.id, 1);
  await closeCodes(prisma);
  refused(await buyer.pay(late), 409, "DIGITAL_CODES_CLOSED", "a checkout while closed");
  refused(await upload(["LIMA-3"]), 409, "DIGITAL_CODES_CLOSED", "an upload while closed");
  const byHand = await call("/manual-orders", "POST", {
    idempotencyKey: `${testId}-hand`,
    customer: { fullName: "زبون بالهاتف", phone: `0770${String(Date.now()).slice(-7)}` },
    address: { governorate: "بغداد", city: "الكرادة", line1: "شارع ٦٢" },
    items: [{ variantId: card.variant.id, quantity: 1 }],
  });
  refused(byHand, 409, "DIGITAL_CODES_CLOSED", "an order by hand while closed");
  assert.equal((await deliver(owed)).payload.delivered, 1, "what was sold is still delivered");

  console.log("digital codes: closed until opened, sealed, once each, stock is codes — passed");
} finally {
  await closeCodes(prisma);
  server.close();
  await prisma.$disconnect();
}
