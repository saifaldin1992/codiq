/**
 * ق-418 — a market order's receipt code is its buyer's: he reads it on his order's page and gives it
 * at the door.
 *
 *   1. NOTHING THE SERVER ANSWERS THE STORE carries the code: the conversation where the assistant
 *      showed the order, the inbox, the order, its market part, the orders list, its history. The
 *      buyer's own conversation says where the code is; his order's page shows it.
 *   2. A MESSAGE WRITTEN BEFORE THE RULE loses its code when the migration runs, and the database
 *      takes the code out of any card written with one.
 *   3. THE LOG tells the two completions apart: by the code, and from the status list without it —
 *      which stays allowed, and keeps the merchant's own note.
 *
 * Run: pnpm receipt-code:test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `rcpt${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
await prisma.storefrontRateLimit.deleteMany({});

const MIGRATION = new URL(
  "../../prisma/migrations/20261231994000_q418_receipt_code/migration.sql",
  import.meta.url
);
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

/** Every value in a JSON answer, however deep. */
const valuesIn = (value) =>
  value && typeof value === "object" ? Object.values(value).flatMap(valuesIn) : [String(value)];

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, shopper, buy } = world;
  const at = `/merchant/stores/${A.store.slug}`;
  const move = async (order, toStatus, note) => {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
    const moved = await A.api.request(`${at}/orders/${order.id}/status`, {
      method: "POST",
      body: { toStatus, expectedVersion: version, note },
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  };
  const onItsWay = async () => {
    const order = await buy(shopper, A);
    for (const status of ["processing", "preparation", "out_for_delivery"])
      await move(order, status);
    return order;
  };
  const codeOf = async (order) =>
    (await prisma.orderHandoverCode.findUniqueOrThrow({ where: { orderId: order.id } })).code;
  const lastNote = async (order) =>
    (
      await prisma.orderStatusEvent.findFirstOrThrow({
        where: { orderId: order.id, toStatus: "completed" },
      })
    ).note;

  // ── 1. what each side is told ────────────────────────────────────────────
  const order = await onItsWay();
  const code = await codeOf(order);
  const opened = await shopper.api.request("/market/messages", {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  const thread = opened.payload.conversation.id;
  const asked = await shopper.api.request(`/market/messages/${thread}`, {
    method: "POST",
    body: { action: "orders" },
  });
  const card = asked.payload.messages.find((message) => message.card?.type === "order").card;
  assert.equal(card.orderId, order.id);
  assert.equal("handoverCode" in card, false, "the card is read by both sides");
  assert.equal(card.codeOnOrderPage, true, "…so it says where his code is");
  await shopper.api.request(`/market/messages/${thread}`, {
    method: "POST",
    body: { action: "human" },
  });
  const page = await shopper.api.request(`/market/orders/${order.id}`);
  assert.ok(valuesIn(page.payload).includes(code), "the buyer's own order page shows it");
  const storeReads = [
    `${at}/messages`,
    `${at}/messages/${thread}`,
    `${at}/orders`,
    `${at}/orders/${order.id}`,
    `${at}/orders/${order.id}/market`,
    `${at}/orders/${order.id}/history`,
  ];
  for (const path of storeReads) {
    const read = await A.api.request(path);
    assert.equal(read.status, 200, `${path}: ${JSON.stringify(read.payload)}`);
    const text = JSON.stringify(read.payload);
    assert.ok(!valuesIn(read.payload).includes(code), `${path} answers the store the code`);
    assert.ok(!/"(handover|receipt)Code"/i.test(text), `${path} names a code field`);
  }

  // ── 2. messages written before the rule ──────────────────────────────────
  const write = (body) =>
    prisma.conversationMessage.create({
      data: {
        conversationId: thread,
        authorKind: "assistant",
        kind: "card",
        body,
        card: { type: "order", orderId: order.id, handoverCode: code },
      },
    });
  await prisma.$executeRawUnsafe(
    "ALTER TABLE conversation_messages DISABLE TRIGGER conversation_messages_no_receipt_code"
  );
  const old = await write("قديمة");
  assert.equal(old.card.handoverCode, code);
  // The whole file again: it is written to run twice, and it is what cleans the old messages.
  const sql = new Client({ connectionString: process.env.CODIQ_TEST_DATABASE_URL });
  await sql.connect();
  await sql.query(readFileSync(MIGRATION, "utf8")).finally(() => sql.end());
  const cleaned = await prisma.conversationMessage.findUniqueOrThrow({ where: { id: old.id } });
  assert.deepEqual(cleaned.card, { type: "order", orderId: order.id }, "only the code is gone");
  const late = await write("من نسخة أقدم من الخادم");
  assert.equal("handoverCode" in late.card, false, "the database takes it out");

  // ── 3. the log ───────────────────────────────────────────────────────────
  const given = await A.api.request(`${at}/orders/${order.id}/handover`, {
    method: "POST",
    body: { code },
  });
  assert.equal(given.status, 200, JSON.stringify(given.payload));
  assert.equal(await lastNote(order), "سُلِّم برمز الاستلام");
  const quiet = await onItsWay();
  await move(quiet, "completed");
  assert.equal(await lastNote(quiet), "اكتمل بلا رمز استلام");
  const noted = await onItsWay();
  await move(noted, "completed", "استلمه أخوه");
  assert.equal(await lastNote(noted), "اكتمل بلا رمز استلام — استلمه أخوه");

  console.log(
    JSON.stringify({ suite: "receipt-code", status: "passed", reads: storeReads.length })
  );
} finally {
  await world?.unlist();
  server.close();
  await prisma.$disconnect();
}
