/**
 * ق-427 — a message is tried for a day, arrives once, and the owner can send it again:
 *
 *   1. the provider is down for an hour: every message arrives when it is back, once each;
 *   2. the provider takes a message and its answer is lost: the next try does not send a second;
 *   2b. a provider that says when to come back is not asked before;
 *   3. a message is tried for 24 hours from its first attempt, then waits for the owner;
 *   4. an address the provider refuses is tried once; a link that no longer opens is not sent;
 *   5. «رسائل لم تصل»: the list, one again, all again, who may press, and the line in the log;
 *   6. the owner hears of a refusing provider within minutes, and again when it ends.
 *
 * Run: pnpm mail:retry
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { startMailProvider } from "./helpers/mail-provider.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

const testId = `mail-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "mail-retry-test-secret-only-not-for-production"
);
const { processOutboxBatch } = await import("../src/notifications/outbox-worker.ts");
const { HttpEmailProvider } = await import("../src/notifications/notification-provider.ts");
const { evaluateHealth } = await import("../src/services/platform-health.service.ts");

const provider = await startMailProvider();
const mailer = new HttpEmailProvider(
  { apiKey: "re_test_not_a_real_key_0000", from: "Codiq <no-reply@codiq.test>" },
  provider.endpoint
);
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const start = Date.now();
const at = (offset) => new Date(start + offset);

try {
  // The queue is shared by every suite, and this one counts what leaves it.
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE notification_outbox, storefront_rate_limits CASCADE"
  );
  const {
    id: storeId,
    slug,
    token: merchantToken,
  } = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(start).slice(-8)}`,
    password: "MailRetryPass!2026",
  });
  await prisma.notificationOutbox.deleteMany();

  const queue = (name, data = {}) =>
    prisma.notificationOutbox.create({
      data: {
        storeId,
        eventType: "low_stock",
        recipientKind: "merchant",
        channel: "email",
        recipient: `${testId}.${name}@example.com`,
        nextAttemptAt: at(-MINUTE),
        payload: {
          productName: name,
          sku: name,
          stockQuantity: 1,
          lowStockThreshold: 2,
          storeName: "متجر",
        },
        ...data,
      },
    });
  const read = (row) => prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } });
  /** The worker's passes over a stretch of time, one a minute. */
  const work = async (from, to, step = MINUTE) => {
    for (let time = from; time <= to; time += step)
      await processOutboxBatch(mailer, { now: at(time) });
  };
  const arrived = (name) =>
    provider.delivered.filter(({ to }) => to === `${testId}.${name}@example.com`).length;

  // 1 ─ an hour without a provider
  const names = ["one", "two", "three", "four", "five"];
  const rows = [];
  for (const name of names) rows.push(await queue(name));
  provider.mode = "down";
  await work(0, 8 * MINUTE);
  const failing = async () =>
    (await evaluateHealth()).find(({ kind }) => kind === "outbox_failing")?.failing;
  assert.equal(await failing(), true, "6: a refusing provider is known within minutes");
  await work(9 * MINUTE, HOUR);
  for (const row of rows)
    assert.equal((await read(row)).status, "retry_scheduled", "1: an hour gives nothing up");
  provider.mode = "up";
  await work(HOUR + MINUTE, HOUR + 20 * MINUTE);
  for (const name of names) assert.equal(arrived(name), 1, `1: ${name} arrives, once`);
  for (const row of rows) assert.equal((await read(row)).status, "sent");
  assert.equal(await failing(), false, "6: …and it ends with the outage");

  // 2 ─ the answer is lost, once with the same words and once after they moved
  const same = await queue("same");
  const moved = await queue("moved");
  provider.mode = "cut";
  await work(0, 0);
  assert.equal((await read(same)).status, "retry_scheduled", "2: no answer is not a success");
  await prisma.notificationOutbox.update({
    where: { id: moved.id },
    data: { payload: { ...moved.payload, stockQuantity: 0 } },
  });
  provider.mode = "up";
  await work(MINUTE, 2 * MINUTE);
  assert.deepEqual([arrived("same"), arrived("moved")], [1, 1], "2: one message, one arrival");
  assert.equal((await read(same)).status, "sent");
  assert.equal((await read(moved)).status, "sent", "2: taken before is sent, whatever it says now");

  // 2b ─ «come back in an hour»
  const busy = await queue("busy");
  provider.mode = "busy";
  provider.comeBackIn = 3600;
  const asked = provider.requests;
  await work(0, 55 * MINUTE);
  assert.equal(provider.requests - asked, 1, "2b: asked once in the hour it named");
  assert.equal((await read(busy)).lastOutcome, "http_failed:429:rate_limit_exceeded");
  provider.mode = "up";
  await work(HOUR, HOUR + MINUTE);
  assert.equal(arrived("busy"), 1);

  // 3 ─ a day, and no more
  const day = await queue("day");
  provider.mode = "down";
  await work(0, 23 * HOUR + 30 * MINUTE, 5 * MINUTE);
  assert.equal((await read(day)).status, "retry_scheduled", "3: tried through the whole day");
  await work(23 * HOUR + 35 * MINUTE, 25 * HOUR, 5 * MINUTE);
  assert.equal((await read(day)).status, "dead_letter", "3: …and the day ends");
  const tried = (await read(day)).attemptCount;
  assert.ok(tried >= 90 && tried <= 110, `3: every quarter of an hour, not more: ${tried}`);
  const halted = await queue("halted", { firstAttemptAt: at(-25 * HOUR) });
  provider.mode = "up";
  await work(0, 0);
  assert.equal((await read(halted)).status, "dead_letter", "3: a worker that was away all day");
  assert.equal(arrived("halted"), 0);

  // 4 ─ nothing to retry
  const typo = await queue("typo");
  provider.mode = "refuse";
  const before = provider.requests;
  await work(0, 5 * MINUTE);
  assert.equal((await read(typo)).status, "dead_letter", "4: a refused address waits for a person");
  assert.equal(provider.requests - before, 1, "4: …after one try");
  provider.mode = "up";
  const reset = await queue("reset", {
    storeId: null,
    eventType: "auth.password_reset",
    payload: { expiresInMinutes: 45, resetPath: "/reset?token=x" },
    createdAt: at(-50 * MINUTE),
  });
  await work(0, 0);
  const expired = await read(reset);
  assert.deepEqual([expired.status, expired.lastOutcome], ["dead_letter", "link_expired"]);
  assert.equal(arrived("reset"), 0, "4: a dead link is not sent");
  const unheard = await queue("unheard");
  await processOutboxBatch(null, { now: at(0) });
  assert.equal((await read(unheard)).lastOutcome, "no_provider_configured");

  // 5 ─ the owner's list and button
  const owner = await platformOwnerToken(request, testId);
  const list = async (query = "") =>
    (await request(`/platform/mail/failed${query}`, { token: owner })).payload;
  const { failed } = await list();
  assert.equal(failed.length, 5, JSON.stringify(failed));
  const shown = Object.fromEntries(failed.map((row) => [row.id, row]));
  assert.equal(shown[typo.id].recipient, "•••@example.com", "5: whose it is stays with the store");
  assert.equal(shown[typo.id].store.slug, slug);
  assert.equal(shown[typo.id].reason, "http_failed:422:validation_error");
  assert.deepEqual([shown[day.id].canResend, shown[reset.id].canResend], [true, false]);
  const first = await list("?limit=3");
  const second = await list(`?limit=3&cursor=${encodeURIComponent(first.nextCursor)}`);
  assert.deepEqual([first.failed.length, second.failed.length, second.nextCursor], [3, 2, null]);

  const press = (path, token = owner) =>
    request(`/platform/mail/failed${path}`, { method: "POST", token });
  assert.equal(
    (await press(`/${day.id}/resend`, merchantToken)).status,
    403,
    "5: not a merchant's"
  );
  assert.equal((await press(`/${reset.id}/resend`)).payload.error.code, "MAIL_NOT_RESENDABLE");
  assert.equal((await press(`/${same.id}/resend`)).payload.error.code, "MAIL_NOT_FAILED");
  assert.equal((await press("/not-an-id/resend")).status, 404);

  assert.deepEqual((await press(`/${day.id}/resend`)).payload, { resent: 1 });
  const again = await read(day);
  assert.deepEqual([again.status, again.attemptCount, again.firstAttemptAt], ["pending", 0, null]);
  await processOutboxBatch(mailer);
  assert.equal((await read(day)).status, "sent");
  assert.equal(arrived("day"), 1, "5: the button sends it");

  assert.deepEqual((await press("/resend")).payload, { resent: 3, more: false });
  await processOutboxBatch(mailer);
  assert.deepEqual(["typo", "halted", "unheard", "reset"].map(arrived), [1, 1, 1, 0]);
  assert.deepEqual((await press("/resend")).payload, { resent: 0, more: false });
  assert.deepEqual(
    (await list()).failed.map(({ id }) => id),
    [reset.id]
  );
  const lines = await prisma.platformAuditEvent.findMany({
    where: { action: "mail_resent" },
    orderBy: { createdAt: "desc" },
    take: 2,
  });
  assert.deepEqual(
    lines.map(({ metadata }) => metadata.count),
    [3, 1],
    "5: each press is a line"
  );

  console.log(
    JSON.stringify({ suite: "mail-retry", status: "passed", delivered: provider.delivered.length })
  );
} finally {
  await prisma.notificationOutbox.deleteMany();
  await provider.close();
  server.close();
  await prisma.$disconnect();
}
