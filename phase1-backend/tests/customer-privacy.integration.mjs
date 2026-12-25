/**
 * ق-505 — «خصوصية الزبائن»: a shopper asks a store to delete his data without an account, and the
 * store does it.
 *
 *   1. HE ASKS with his order's number and his phone. A wrong pair is one plain 404, whatever was
 *      wrong in it; asking twice is one request; nothing is deleted yet.
 *   2. THE STORE sees who asked, in «يحتاج متابعة» too. An employee without the permission, and
 *      another merchant, see nothing and delete nobody.
 *   3. AN OPEN ORDER is refused in words said to the merchant, and the request stays.
 *   4. DELETED: not a word of his is left in the database, his request is closed, the order keeps
 *      its number and its money, and the activity log says who did it without naming him.
 *   5. LEFT AS HE IS: a request may be closed without deleting anybody; he may ask again; and if
 *      he deletes himself, his request is answered.
 *   6. A MARKET SHOPPER's account is his alone: the store is told where he deletes it.
 *
 * Run: pnpm customer-privacy:test
 */
import assert from "node:assert/strict";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { tracesOf } from "./helpers/personal-trace.mjs";
import { livedInCustomer, newTag } from "./helpers/lived-in-account.mjs";

process.env.CODIQ_ENCRYPTION_KEY ??= "privacy-test-root-not-a-secret-0123456789abc";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const testId = `priv${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const bucket = await startMotoBucket(4612, `codiq-${testId}`);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const phone = `+96476${digits}5`;

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, B, client, staffA } = world;
  const tag = newTag();
  const customer = await livedInCustomer({ prisma, world, phone, tag, clearLimits });
  const row = (id) => prisma.customer.findUniqueOrThrow({ where: { id } });
  const orderRow = (id) => prisma.storeOrder.findUniqueOrThrow({ where: { id } });
  const { orderNumber, totalIqd } = await orderRow(customer.order.id);

  const visitor = client();
  const ask = async (body, slug = B.store.slug) => {
    await clearLimits();
    const path = `/store/${slug}/privacy/erasure-requests`;
    const { status, payload } = await visitor.request(path, { method: "POST", body });
    return [status, payload.error?.code ?? payload];
  };
  const desk = `/merchant/stores/${B.store.slug}`;
  const waiting = async (api = B.api) => {
    const { status, payload } = await api.request(`${desk}/privacy/erasure-requests`);
    assert.equal(status, 200, JSON.stringify(payload));
    return payload.requests;
  };
  const erase = (id, api = B.api) =>
    api.request(`${desk}/customers/${id}/erase`, { method: "POST", body: {} });
  const decline = (id, api = B.api) =>
    api.request(`${desk}/privacy/erasure-requests/${id}/decline`, { method: "POST", body: {} });
  const refusal = async (answer) => {
    const { status, payload } = await answer;
    return [status, payload.error?.code];
  };

  // ── 1. he asks ───────────────────────────────────────────────────────────
  const miss = [404, "RESOURCE_NOT_FOUND"];
  assert.deepEqual(await ask({ orderNumber, phone: "+9647700000001" }), miss, "another phone");
  assert.deepEqual(await ask({ orderNumber: "999999", phone }), miss, "another order");
  assert.deepEqual(await ask({ orderNumber, phone }, A.store.slug), miss, "another store");
  assert.equal((await ask({ phone }))[0], 400);
  assert.deepEqual(await waiting(), [], "a miss leaves nothing behind");
  const local = `0${phone.slice(4)}`;
  assert.deepEqual(await ask({ orderNumber, phone: local }), [202, { received: true }]);
  assert.deepEqual(await ask({ orderNumber, phone }), [202, { received: true }], "again");
  assert.equal((await row(customer.id)).erasedAt, null, "the store has not answered");

  // ── 2. the store sees it ─────────────────────────────────────────────────
  const [request, ...others] = await waiting();
  assert.deepEqual(others, [], "asking twice is one request");
  assert.deepEqual(request.customer, {
    id: customer.id,
    fullName: `زينب ${tag}`,
    phone,
    ordersCount: 1,
  });
  const attention = async () => (await B.api.request(`${desk}/attention`)).payload.counts.privacy;
  assert.equal(await attention(), 1);
  for (const api of [A.api, staffA, visitor]) {
    const seen = await api.request(`${desk}/privacy/erasure-requests`);
    assert.ok([401, 403].includes(seen.status), `${seen.status}`);
    assert.ok([401, 403].includes((await erase(customer.id, api)).status));
    assert.ok([401, 403].includes((await decline(request.id, api)).status));
  }
  const employee = `/merchant/stores/${A.store.slug}/customers/${customer.id}/erase`;
  const asEmployee = await staffA.request(employee, { method: "POST", body: {} });
  assert.equal(asEmployee.status, 403, "an employee of the store itself needs settings.manage");
  const foreign = await A.api.request(employee, { method: "POST", body: {} });
  assert.equal(foreign.status, 404, "his own door does not open on another store's customer");
  assert.equal((await row(customer.id)).erasedAt, null);

  // ── 3. an open order ─────────────────────────────────────────────────────
  const { id: orderId } = customer.order;
  await prisma.storeOrder.update({ where: { id: orderId }, data: { status: "out_for_delivery" } });
  const open = await erase(customer.id);
  assert.deepEqual([open.status, open.payload.error.code], [409, "ACCOUNT_HAS_OPEN_ORDER"]);
  assert.match(open.payload.error.message, /لهذا الزبون طلب لم يكتمل/, "said to the merchant");
  assert.equal((await waiting()).length, 1);
  await prisma.storeOrder.update({ where: { id: orderId }, data: { status: "completed" } });

  // ── 4. deleted ───────────────────────────────────────────────────────────
  const done = await erase(customer.id);
  assert.deepEqual([done.status, done.payload], [200, { erased: true }]);
  assert.deepEqual(await tracesOf(prisma, [tag]), [], "no word of his is left anywhere");
  assert.deepEqual(await tracesOf(prisma, [phone.slice(4)], { storeId: B.store.id }), []);
  assert.deepEqual(await waiting(), []);
  assert.equal(await attention(), 0);
  const closed = await prisma.customerErasureRequest.findUniqueOrThrow({
    where: { id: request.id },
  });
  assert.equal(closed.outcome, "erased");
  assert.ok(closed.closedAt);
  const kept = await orderRow(orderId);
  assert.deepEqual([kept.orderNumber, kept.totalIqd], [orderNumber, totalIqd]);
  const logged = await prisma.storeAuditEvent.findMany({
    where: { storeId: B.store.id, action: "customer.erased" },
  });
  assert.deepEqual(
    logged.map((event) => [event.entityId, event.actorKind, event.actorId]),
    [[customer.id, "merchant", B.merchantId]]
  );
  assert.deepEqual(await refusal(erase(customer.id)), miss, "once");
  assert.deepEqual(await ask({ orderNumber, phone }), miss, "and he is nobody to ask for");

  // ── 5. left as he is ─────────────────────────────────────────────────────
  const next = newTag();
  const returning = await livedInCustomer({ prisma, world, phone, tag: next, clearLimits });
  const again = { orderNumber: (await orderRow(returning.order.id)).orderNumber, phone };
  assert.equal((await ask(again))[0], 202);
  const [second] = await waiting();
  assert.equal((await decline(second.id)).status, 200);
  assert.deepEqual(await refusal(decline(second.id)), miss, "answered once");
  assert.deepEqual(await waiting(), []);
  assert.equal((await row(returning.id)).erasedAt, null);
  assert.equal((await ask(again))[0], 202, "he may ask again");
  await returning.send("/account/erase", "POST", { password: returning.password });
  assert.deepEqual(await waiting(), [], "he did it himself");

  // ── 6. a market shopper ──────────────────────────────────────────────────
  const bought = await world.buy(world.shopper, B);
  await prisma.storeOrder.update({ where: { id: bought.id }, data: { status: "completed" } });
  const { customerId } = await orderRow(bought.id);
  assert.deepEqual(await refusal(erase(customerId)), [409, "CUSTOMER_OF_THE_MARKET"]);
  assert.equal((await row(customerId)).erasedAt, null);

  console.log(JSON.stringify({ suite: "customer-privacy", status: "passed" }));
} finally {
  await world?.unlist();
  server.close();
  await bucket.stop();
  await prisma.$disconnect();
}
