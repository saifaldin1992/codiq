/**
 * ق-413 — the cash of a delivered order stays with whoever delivered it until the merchant says
 * where it went.
 *
 *   1. RETURNED AFTER DELIVERY: the company keeps the cash on its line until the merchant marks
 *      «استلمت النقد» or «رجع للزبون»; an order returned from the door never had any;
 *   2. ONE MARK, ONCE: the two words exclude each other, and only a returned order's cash can have
 *      gone back to the shopper;
 *   3. WHAT IS HELD HAS NO WINDOW: an order of seventy days ago is in the total and in the list,
 *      and the dates of the screen choose the movement table alone;
 *   4. NO COMPANY NAMED: a delivered order nobody wrote a courier on is a line of its own; a sale
 *      at the till, an order picked up at the store and one of digital products alone were never
 *      in a courier's hands;
 *   5. ANOTHER STORE sees and marks nothing of it.
 *
 * Run: pnpm courier-cash:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore, storeOrderMaker } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const DAY = 86_400_000;
const testId = `ccash-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "courier-cash-test-secret-only-not-for-production"
);

try {
  const [mine, other] = await Promise.all(
    ["a", "b"].map((tag, index) =>
      merchantWithOneStore(request, prisma, {
        testId,
        tag,
        phone: `+9647${index + 8}${String(Date.now()).slice(-8)}`,
        password: "CourierCash!2026",
      })
    )
  );
  const makeOrder = storeOrderMaker(prisma, mine.id, `${testId}-o`);
  const at = (store) => `/merchant/stores/${store.slug}/orders`;
  const move = async (order, toStatus, extra = {}) => {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
    const moved = await request(`${at(mine)}/${order.id}/status`, {
      method: "POST",
      token: mine.token,
      body: { toStatus, expectedVersion: version, returnReason: "other", ...extra },
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  };
  const report = async (store = mine, query = "") => {
    const read = await request(`${at(store)}/cod-reconciliation${query}`, { token: store.token });
    assert.equal(read.status, 200, JSON.stringify(read.payload));
    return read.payload;
  };
  const mark = async (orders, outcome, store = mine) => {
    const answer = await request(`${at(store)}/cod-collected`, {
      method: "POST",
      token: store.token,
      body: { orderIds: orders.map((order) => order.id), ...(outcome ? { outcome } : {}) },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.marked;
  };
  const heldBy = (page, name) => page.heldNow.find((row) => row.courierName === name)?.heldIqd ?? 0;
  const listed = (page) => page.outstanding.map((row) => row.orderNumber).sort();

  // ── 1. delivered for 53,000, then returned ─────────────────────────────────
  const parcel = { status: "preparation", subtotalIqd: 50000, deliveryFeeIqd: 3000 };
  const sent = async (courierName, fields = {}) => {
    const order = await makeOrder({ ...parcel, totalIqd: 53000, ...fields });
    await move(order, "out_for_delivery", courierName ? { courierName } : {});
    return order;
  };
  const COMPANY = "شركة الرافدين";
  const kept = await sent(COMPANY);
  await move(kept, "completed");
  assert.equal(heldBy(await report(), COMPANY), 53000, "delivered: the company holds it");
  await move(kept, "returned");
  const back = await report();
  assert.equal(heldBy(back, COMPANY), 53000, "returned: still with the company");
  assert.deepEqual(
    back.outstanding.map((row) => [row.orderNumber, row.codIqd, row.returned]),
    [[kept.orderNumber, 53000, true]],
    "the list names it, and says that it came back"
  );
  const line = back.couriers.find((row) => row.courierName === COMPANY);
  assert.deepEqual(
    [line.delivered, line.returned, line.collectedIqd, line.outstandingIqd],
    [0, 1, 53000, 53000],
    "the movement table counts its cash too"
  );

  const refused = await sent(COMPANY);
  await move(refused, "returned");
  assert.equal(heldBy(await report(), COMPANY), 53000, "refused at the door: no cash moved");
  assert.equal(await mark([refused]), 0, "…so there is none to receive");
  assert.equal(await mark([refused], "refunded"), 0, "…nor to give back");

  // ── 2. one mark, once ──────────────────────────────────────────────────────
  assert.equal(await mark([kept]), 1, "the merchant received the cash of a returned order");
  assert.equal(heldBy(await report(), COMPANY), 0);
  assert.equal(await mark([kept], "refunded"), 0, "what he received the company did not give back");
  const received = (await report()).couriers.find((row) => row.courierName === COMPANY);
  assert.deepEqual([received.collectedIqd, received.receivedIqd], [53000, 53000]);

  const givenBack = await sent(COMPANY);
  await move(givenBack, "completed");
  assert.equal(await mark([givenBack], "refunded"), 0, "a delivered order's cash is his");
  await move(givenBack, "returned");
  assert.equal(await mark([givenBack], "refunded"), 1, "the company gave the shopper his money");
  assert.equal(await mark([givenBack]), 0, "…so it has none for the merchant");
  assert.equal(heldBy(await report(), COMPANY), 0);
  const afterBoth = (await report()).couriers.find((row) => row.courierName === COMPANY);
  assert.deepEqual([afterBoth.collectedIqd, afterBoth.outstandingIqd], [53000, 0]);
  const page = await request(`${at(mine)}/${givenBack.id}`, { token: mine.token });
  assert.ok(page.payload.order.codRefundedAt, "the order's own page says so");
  assert.equal(page.payload.order.codCollectedAt, null);
  await assert.rejects(
    prisma.storeOrder.update({
      where: { id: givenBack.id },
      data: { codCollectedAt: new Date() },
    }),
    /store_orders_cod_refunded/,
    "the database keeps the two words apart"
  );
  await assert.rejects(
    prisma.storeOrder.update({
      where: { id: (await makeOrder({ ...parcel, totalIqd: 53000 })).id },
      data: { codCollectedAt: new Date() },
    }),
    /store_orders_cod_after_delivery/,
    "an order that was not delivered brought no cash"
  );
  const unknown = await request(`${at(mine)}/cod-collected`, {
    method: "POST",
    token: mine.token,
    body: { orderIds: [kept.id], outcome: "lost" },
  });
  assert.equal(unknown.status, 422, "two words, and no third");

  // ── 3. what is held has no window ──────────────────────────────────────────
  const old = await makeOrder({
    ...parcel,
    totalIqd: 53000,
    status: "completed",
    courierName: "ناقل قديم",
    handedOverAt: new Date(Date.now() - 70 * DAY),
  });
  const today = await report();
  assert.equal(heldBy(today, "ناقل قديم"), 53000, "seventy days old, and still owed");
  assert.equal(today.heldNowIqd, 53000, "the total is every company's");
  assert.deepEqual(listed(today), [old.orderNumber], "…and it is there to be marked");
  assert.equal(today.outstandingTotal, 1);
  assert.equal(
    today.couriers.some((row) => row.courierName === "ناقل قديم"),
    false,
    "the dates choose the movement table"
  );

  // ── 4. no company named ────────────────────────────────────────────────────
  const unnamed = await sent(null);
  await move(unnamed, "completed");
  const { handedOverAt } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: unnamed.id } });
  assert.equal(handedOverAt, null, "nobody wrote who carried it");
  await makeOrder({ totalIqd: 9000, subtotalIqd: 9000, status: "completed", source: "pos" });
  await makeOrder({
    totalIqd: 8000,
    subtotalIqd: 8000,
    status: "completed",
    fulfilment: "pickup",
  });
  await makeOrder({
    ...parcel,
    totalIqd: 53000,
    status: "completed",
    receivedIqd: 53000,
    receivedMethod: "cash",
  });
  const card = await prisma.product.create({
    data: {
      storeId: mine.id,
      name: "بطاقة",
      sku: `${testId}-card`,
      priceIqd: 7000,
      digitalKind: "content",
      digitalContent: "النصّ",
    },
  });
  const sold = (product) => ({
    productId: product?.id ?? null,
    productName: product?.name ?? "قميص",
    quantity: 1,
    unitPriceIqd: 7000,
    lineTotalIqd: 7000,
  });
  const ofCards = { totalIqd: 7000, subtotalIqd: 7000, status: "preparation" };
  const digital = await makeOrder({ ...ofCards, items: { create: [sold(card)] } });
  await move(digital, "out_for_delivery", { courierName: COMPANY });
  await move(digital, "completed");
  assert.equal(await mark([digital]), 0, "digital products alone: no company brought its cash");
  const both = await report();
  assert.equal(heldBy(both, COMPANY), 0);
  const handed = both.couriers.find((row) => row.courierName === COMPANY);
  assert.deepEqual([handed.handedOver, handed.outstandingIqd], [3, 0], "…nor carried a parcel");
  assert.equal(heldBy(both, null), 53000, "a line with no name; the till and the counter are not");
  assert.equal(both.heldNowIqd, 106000);
  assert.deepEqual(listed(both), [old.orderNumber, unnamed.orderNumber].sort());
  const mixed = await makeOrder({
    ...ofCards,
    status: "completed",
    totalIqd: 14000,
    subtotalIqd: 14000,
    items: { create: [sold(card), sold(null)] },
  });
  assert.equal(heldBy(await report(), null), 67000, "one thing to carry brings the courier back");
  assert.equal(await mark([mixed]), 1);

  // ── 5. another store ───────────────────────────────────────────────────────
  assert.deepEqual((await report(other)).heldNow, []);
  assert.equal(await mark([old, unnamed], undefined, other), 0);
  assert.equal(await mark([old, unnamed]), 2, "his own store marks the old one and the unnamed");
  const done = await report();
  assert.deepEqual([done.heldNow, done.heldNowIqd, done.outstanding], [[], 0, []]);

  console.log(JSON.stringify({ suite: "courier-cash", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
