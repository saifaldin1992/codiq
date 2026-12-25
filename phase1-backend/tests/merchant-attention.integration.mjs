/**
 * Ideas study ل-1/ل-2 — what waits on the store: the counts behind the menu's dots and the top
 * bar's «يحتاج متابعة», each the same rule as the screen it opens.
 *
 *   orders   — new and processing (not completed); returns — still «requested»;
 *   unconfirmed — those of them whose customer has not said yes (ق-473);
 *   tickets  — open or in progress (not awaiting the shopper); messages — unread by the store
 *   once the assistant has handed the conversation over, and zero again once the store reads it.
 *
 * Each number is gated by its own permission: an employee without `messages.reply` gets no
 * messages key; another merchant cannot read the store's counts at all; and the same merchant's
 * second store has counts of its own.
 *
 * Run: pnpm merchant-attention:test
 */
import assert from "node:assert/strict";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `att${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [{ scope: { startsWith: "market_register" } }, { scope: { startsWith: "message" } }],
  },
});
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));

let world;
try {
  world = await messagingWorld({
    prisma,
    base: `http://127.0.0.1:${server.address().port}`,
    testId,
    digits,
  });
  const { A, A2, B, staffA, staffNoCode, shopper, buy } = world;
  const attention = async (api, m) => {
    const answer = await api.request(`/merchant/stores/${m.store.slug}/attention`);
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.counts;
  };
  const nothing = { orders: 0, unconfirmed: 0, returns: 0, tickets: 0, messages: 0, privacy: 0 };
  assert.deepEqual(await attention(A.api, A), nothing);

  const marketOrder = await buy(shopper, A); // «new»
  const customer = await prisma.customer.create({
    data: { storeId: A.store.id, fullName: "زبون", isGuest: true },
  });
  const order = (status) =>
    prisma.storeOrder.create({
      data: {
        storeId: A.store.id,
        customerId: customer.id,
        orderNumber: `${testId}-${status}`,
        customerName: "زبون",
        subtotalIqd: 5000,
        totalIqd: 5000,
        source: "storefront",
        status,
      },
    });
  const processing = await order("processing");
  const completed = await order("completed");
  const ret = (orderId, status) =>
    prisma.returnRequest.create({
      data: {
        storeId: A.store.id,
        orderId,
        customerId: customer.id,
        reason: "مقاس غير مناسب",
        reversalDeadline: new Date(Date.now() + 86_400_000),
        status,
      },
    });
  await ret(completed.id, "requested");
  await ret(processing.id, "withdrawn");
  const ticket = (orderId, status) =>
    prisma.supportTicket.create({
      data: {
        storeId: A.store.id,
        orderId,
        type: "other",
        description: "وصلني المنتج بلون مختلف عن الصورة",
        status,
      },
    });
  await ticket(marketOrder.id, "open");
  await ticket(processing.id, "in_progress");
  await ticket(completed.id, "awaiting_customer");

  // Two answers the assistant cannot place hand the conversation to the store: unread for it.
  const opened = await shopper.api.request("/market/messages", {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  const conversation = opened.payload.conversation.id;
  for (const body of ["قزحبلوط", "قزحبلوط ثاني"])
    await shopper.api.request(`/market/messages/${conversation}`, {
      method: "POST",
      body: { body },
    });

  const full = { orders: 2, unconfirmed: 2, returns: 1, tickets: 2, messages: 1, privacy: 0 };
  assert.deepEqual(await attention(A.api, A), full, "the owner sees them all");
  // ق-505: a request to delete a shopper's data is the store's own to answer.
  const { privacy: _privacy, ...forStaff } = full;
  assert.deepEqual(await attention(staffA, A), forStaff, "an employee with messages.reply too");
  const { messages, ...withoutMessages } = forStaff;
  assert.equal(messages, 1);
  assert.deepEqual(
    await attention(staffNoCode, A),
    withoutMessages,
    "no messages.reply: the key is absent, not zero"
  );
  const foreign = await B.api.request(`/merchant/stores/${A.store.slug}/attention`);
  assert.ok([403, 404].includes(foreign.status), `another merchant: ${foreign.status}`);
  assert.deepEqual(
    await attention(A2.api, A2),
    nothing,
    "the same merchant's other store counts its own"
  );

  // Reading it clears the dot; moving an order on lowers the orders count.
  await A.api.request(`/merchant/stores/${A.store.slug}/messages/${conversation}`);
  await prisma.storeOrder.update({ where: { id: processing.id }, data: { status: "preparation" } });
  assert.deepEqual(await attention(A.api, A), { ...full, orders: 1, unconfirmed: 1, messages: 0 });

  console.log(JSON.stringify({ suite: "merchant-attention", status: "passed" }));
} finally {
  await world?.unlist();
  server.close();
  await prisma.$disconnect();
}
