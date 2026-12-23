/**
 * ق-473 — «أكّد ويه الزبون»: the store asks the customer about an order and writes what came of it.
 *
 *   · an order the customer placed waits for a word until «أكّد»; «لم يردّ» and «أجّل» leave it
 *     waiting. The list, its CSV, the chip's number and the top bar's say the same;
 *   · what the store wrote itself, a sale at the till and an order already being packed wait for
 *     no word, and take no mark;
 *   · every mark stays in the order's record with who wrote it and when, one of them the newest —
 *     however many press at once — and the store's full copy holds them;
 *   · writing one is the order's own permission; the status and the version do not move, and the
 *     customer sees none of it.
 *
 * Run: pnpm order-contact:test
 */
import assert from "node:assert/strict";
import {
  merchantOrders,
  merchantWithOneStore,
  storeOrderMaker,
} from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";
import { hireOrderStaff } from "./helpers/order-staff.mjs";

const testId = `asked-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "order-contact-test-secret-only-not-for-production"
);

try {
  const password = "OrderContactPass!2026";
  const open = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+96477${String(Date.now() + n).slice(-8)}`,
      password,
    });
  const store = await open("m", 0);
  const other = await open("n", 1);
  const { token } = store;
  const at = `/merchant/stores/${store.slug}`;

  const line = { productName: "قميص", quantity: 1, unitPriceIqd: 5000, lineTotalIqd: 5000 };
  const maker = storeOrderMaker(prisma, store.id, testId);
  const make = (fields) => maker({ items: { create: [line] }, ...fields }); // the file is by line
  const asked = await make({ status: "new" });
  const market = await make({ status: "processing", viaMarket: true });
  const typed = await make({ status: "new", source: "manual" });
  const till = await make({ status: "completed", source: "pos" });
  const packed = await make({ status: "preparation" });

  const press = (order, mark, by = token, slug = store.slug) =>
    request(`/merchant/stores/${slug}/orders/${order.id}/contact-marks`, {
      method: "POST",
      token: by,
      body: { mark },
    });
  const waiting = async (params = {}) => {
    const rows = await merchantOrders(request, store, { status: "unconfirmed", ...params });
    return rows.map((row) => row.id).sort();
  };
  const page = async (order) => (await request(`${at}/orders/${order.id}`, { token })).payload.order;
  const numbers = async () => {
    const board = await request(`${at}/order-status-counts`, { token });
    const bar = await request(`${at}/attention`, { token });
    return [board.payload.counts.unconfirmed, bar.payload.counts.unconfirmed];
  };
  const both = [asked.id, market.id].sort();

  // ── who waits for a word ─────────────────────────────────────────────────
  assert.deepEqual(await waiting(), both, "what customers placed and nobody packed yet");
  assert.deepEqual(await numbers(), [2, 2], "the chip and the top bar count the list");
  assert.deepEqual(await waiting({ channel: "market" }), [market.id], "beside another filter");
  assert.deepEqual(await waiting({ channel: "pos" }), [], "the till's sales are not brought in");
  const rows = await merchantOrders(request, store);
  const markOf = (list, order) => list.find((row) => row.id === order.id).contactMark;
  assert.equal(markOf(rows, asked), "none");
  for (const order of [typed, till, packed]) assert.equal(markOf(rows, order), null);
  assert.deepEqual((await page(asked)).contact, { waits: true, marks: [] });
  assert.equal((await page(typed)).contact.waits, false);

  // ── «لم يردّ» twice, then «أكّد» ─────────────────────────────────────────
  for (const count of [1, 2]) {
    const missed = await press(asked, "no_answer");
    assert.equal(missed.status, 201, JSON.stringify(missed.payload));
    assert.equal(missed.payload.order.contact.marks.length, count, "each call is written");
  }
  assert.deepEqual(await waiting(), both, "no answer is not a yes");
  assert.equal(markOf(await merchantOrders(request, store), asked), "no_answer");
  const missedOnly = await merchantOrders(request, store, { contact: "no_answer" });
  assert.deepEqual(
    missedOnly.map((row) => row.id),
    [asked.id],
    "and those who did not answer can be listed alone"
  );

  const staff = await hireOrderStaff(request, base, { ...store, testId });
  assert.equal((await press(asked, "confirmed", staff)).status, 201);
  assert.deepEqual(await waiting(), [market.id], "a yes takes it out");
  assert.deepEqual(await numbers(), [1, 1]);
  assert.equal((await press(asked, "confirmed")).status, 201);
  const { contact, status, version } = await page(asked);
  assert.deepEqual(
    contact.marks.map(({ mark, actorKind }) => [mark, actorKind]),
    [
      ["no_answer", "merchant"],
      ["no_answer", "merchant"],
      ["confirmed", "staff"],
    ],
    "the record: what, by whom, in order; a second yes adds nothing"
  );
  assert.ok(contact.marks.every((entry) => !Number.isNaN(Date.parse(entry.createdAt))));
  assert.deepEqual([status, version], ["new", asked.version], "the order itself did not move");
  await press(asked, "postponed");
  assert.deepEqual(await waiting(), both, "put off after a yes: it waits again");

  // ── the CSV is the list ──────────────────────────────────────────────────
  const csv = await fetch(`${base}${at}/orders/export.csv?status=unconfirmed`, {
    headers: { authorization: `Bearer ${token}`, origin: base },
  }).then((answer) => answer.text());
  assert.ok(csv.includes(asked.orderNumber) && csv.includes(market.orderNumber));
  assert.ok(!csv.includes(typed.orderNumber) && !csv.includes(packed.orderNumber));

  // ── many at once: one is the newest ──────────────────────────────────────
  const many = ["no_answer", "postponed", "confirmed", "no_answer", "postponed"];
  const answers = await Promise.all(many.map((mark) => press(market, mark)));
  assert.deepEqual(
    answers.map((answer) => answer.status),
    many.map(() => 201)
  );
  const kept = await prisma.orderContactMark.findMany({ where: { orderId: market.id } });
  assert.equal(kept.length, many.length);
  assert.equal(kept.filter((row) => row.isCurrent).length, 1);

  // ── refused ──────────────────────────────────────────────────────────────
  for (const order of [typed, till, packed]) {
    const refused = await press(order, "confirmed");
    assert.equal(refused.status, 409, order.source);
    assert.equal(refused.payload.error.code, "ORDER_CONTACT_CLOSED");
  }
  assert.equal((await press(asked, "maybe")).status, 422);
  assert.equal((await press({ id: "not-an-id" }, "confirmed")).status, 404);
  assert.equal((await press(asked, "confirmed", other.token, other.slug)).status, 404);
  assert.ok([403, 404].includes((await press(asked, "confirmed", other.token)).status));
  assert.equal((await press(asked, "confirmed", null)).status, 401);
  const unknown = await request(`${at}/orders?contact=maybe`, { token });
  assert.equal(unknown.status, 422, "an unknown word is refused, not passed over");

  // ── the customer's own page ──────────────────────────────────────────────
  const { customerOrder } = await import("../src/services/storefront/orders.ts");
  const customer = await prisma.customer.create({
    data: { storeId: store.id, fullName: "زبون", isGuest: true },
  });
  await prisma.storeOrder.update({ where: { id: asked.id }, data: { customerId: customer.id } });
  const seen = JSON.stringify(await customerOrder(store.id, customer.id, asked.id));
  assert.doesNotMatch(seen, /contact|no_answer|postponed/i, "the mark is the store's note");

  console.log(JSON.stringify({ suite: "order-contact", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
