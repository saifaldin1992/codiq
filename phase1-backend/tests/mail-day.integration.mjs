/**
 * ق-576 — what becomes of a message after Resend takes it, and what the last of its day is for:
 *
 *   1. a message keeps the number Resend gave it;
 *   2. one that comes back joins «رسائل لم تصل» with its reason, once, and is not «sent» any more;
 *   3. a number this copy does not hold is answered and left, for a complaint too;
 *   4. sent again it is a new message to Resend; the button for all leaves out a refused address;
 *   5. a returned address does not wake the owner, a message Resend did not send does;
 *   6. offers leave after everything else;
 *   7. near the end of the day only what cannot wait is sent; the rest goes the next day, or by the
 *      second sender, and an offer always waits; a plan with no day keeps nothing;
 *   8. a day that is spent is not asked again before the next one.
 *
 * Run: pnpm mail:day
 */
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { startTestApi } from "./helpers/json-app.mjs";
import { startMailProvider } from "./helpers/mail-provider.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

const secret = randomBytes(24);
process.env.CODIQ_RESEND_WEBHOOK_SECRET = `whsec_${secret.toString("base64")}`;
process.env.CODIQ_PUBLIC_BASE_URL ??= "https://codiq.test";
const testId = `day-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "mail-day-test-secret-only-not-for-production"
);
const { processOutboxBatch } = await import("../src/notifications/outbox-worker.ts");
const { HttpEmailProvider } = await import("../src/notifications/notification-provider.ts");
const { SecondSenderProvider } = await import("../src/notifications/second-sender.ts");
const { evaluateHealth } = await import("../src/services/platform-health.service.ts");
const { arMailReasons } = await import("../../client/src/i18n/ar-mail.ts");

const resend = await startMailProvider();
const cloudflare = {
  delivered: [],
  async sendEmail(message) {
    this.delivered.push(message);
    return { ok: true, outcome: "cloudflare_accepted" };
  },
};
const from = "Codiq <noreply@codiq.test>";
const first = new HttpEmailProvider(
  { apiKey: "re_test_not_a_real_key_0000", from },
  resend.endpoint
);
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const midnight = (Math.floor(Date.now() / DAY) + 1) * DAY;

try {
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE notification_outbox, storefront_rate_limits CASCADE"
  );
  const { id: storeId } = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag: "a", phone: `+96477${String(Date.now()).slice(-8)}` },
    password: "MailDayPass!2026",
  });
  await prisma.notificationOutbox.deleteMany();

  const addressOf = (name) => `${testId}.${name}@example.com`;
  const queue = (name, eventType = "low_stock", data = {}) =>
    prisma.notificationOutbox.create({
      data: {
        ...{ storeId, eventType, recipientKind: "merchant", channel: "email" },
        recipient: addressOf(name),
        nextAttemptAt: new Date(Date.now() - DAY),
        payload: {
          ...{ productName: name, sku: name, stockQuantity: 1, lowStockThreshold: 2 },
          ...{ storeName: "متجر", expiresInMinutes: 45, resetPath: "/reset?token=x" },
        },
        ...data,
      },
    });
  const read = (row) => prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } });
  const says = async (row) => {
    const { status, lastOutcome } = await read(row);
    return [status, lastOutcome];
  };
  const pass = (mailer = first, at = Date.now()) =>
    processOutboxBatch(mailer, { now: new Date(at) });
  const arrived = (company, name) =>
    company.delivered.filter(({ to }) => to === addressOf(name)).length;
  let news = 0;
  const tell = (type, data) => {
    const [id, timestamp] = [`msg_${testId}_${(news += 1)}`, Math.floor(Date.now() / 1000)];
    const body = { type, created_at: new Date().toISOString(), data };
    const signature = createHmac("sha256", secret)
      .update(`${id}.${timestamp}.${JSON.stringify(body)}`)
      .digest("base64");
    const headers = {
      "svix-id": id,
      "svix-timestamp": String(timestamp),
      "svix-signature": `v1,${signature}`,
    };
    return request("/webhooks/resend", { method: "POST", body, headers });
  };

  // 1 ─ the number, and 2 ─ what came back
  const FATES = {
    gone: ["email.bounced", { bounce: { type: "Permanent", subType: "NoEmail" } }],
    full: ["email.bounced", { bounce: { type: "Transient", subType: "MailboxFull" } }],
    heavy: ["email.bounced", { bounce: { type: "Transient", subType: "MessageTooLarge" } }],
    listed: ["email.suppressed", { suppressed: { type: "OnAccountSuppressionList" } }],
    unsent: ["email.failed", { failed: { reason: "reached_daily_quota" } }],
    bare: ["email.failed", { failed: { reason: "<b>a sentence, not a word</b>" } }],
  };
  const SAID = {
    gone: "returned_address",
    full: "returned_full",
    heavy: "returned_refused:MessageTooLarge",
    listed: "returned_suppressed",
    unsent: "returned_unsent:reached_daily_quota",
    bare: "returned_unsent:unknown",
  };
  const rows = {};
  for (const name of [...Object.keys(FATES), "well"]) rows[name] = await queue(name);
  await pass();
  for (const row of Object.values(rows)) {
    const { status, providerMessageId } = await read(row);
    assert.equal(status, "sent");
    assert.match(providerMessageId, /^accepted-\d+$/, "1: Resend's number is kept");
  }
  for (const [name, [type, more]] of Object.entries(FATES)) {
    const { providerMessageId: email_id } = await read(rows[name]);
    const answer = await tell(type, { email_id, to: [addressOf(name)], ...more });
    assert.deepEqual([answer.status, answer.payload.recorded], [202, true], `2: ${name}`);
    assert.deepEqual(await says(rows[name]), ["dead_letter", SAID[name]]);
    assert.ok(arMailReasons[SAID[name].split(":")[0]], `2: ${name} has its Arabic line`);
    const again = await tell(type, { email_id, ...more });
    assert.equal(again.payload.recorded, false, "2: the same news again changes nothing");
  }
  assert.deepEqual(await says(rows.well), ["sent", "http_accepted"]);

  // 3 ─ the other copy's message, on an address this one mailed too
  for (const type of ["email.bounced", "email.complained"]) {
    const other = await tell(type, { email_id: "the-other-copy", to: [addressOf("well")] });
    assert.deepEqual([other.status, other.payload.reason], [202, "no_matching_message"], type);
  }
  assert.deepEqual(await says(rows.well), ["sent", "http_accepted"], "3: not this copy's news");
  assert.equal(await prisma.notificationComplaint.count({ where: { storeId } }), 0);

  // 5 ─ who wakes the owner
  const waking = async () =>
    (await evaluateHealth()).find(({ kind }) => kind === "outbox_dead_letters").detail;
  assert.match(await waking(), /^3 /, "5: the ones no address refused");

  // 4 ─ sent again
  const owner = await platformOwnerToken(request, testId);
  const press = (path) => request(`/platform/mail/failed${path}`, { method: "POST", token: owner });
  assert.deepEqual((await press("/resend")).payload, { resent: 4, more: false });
  await pass();
  assert.deepEqual(await says(rows.gone), ["dead_letter", "returned_address"]);
  assert.deepEqual(await says(rows.full), ["sent", "http_accepted"]);
  assert.deepEqual(
    [arrived(resend, "full"), arrived(resend, "gone")],
    [2, 1],
    "4: a new message to Resend, not the one it remembers"
  );
  assert.equal((await press(`/${rows.gone.id}/resend`)).payload.resent, 1, "4: one by one");
  const stale = await tell(...[FATES.full[0], { email_id: "accepted-2", ...FATES.full[1] }]);
  assert.equal(stale.payload.recorded, false, "4: old news of a message sent again since");
  await prisma.notificationOutbox.deleteMany();

  // 6 ─ offers last
  const [offers, others] = await Promise.all(
    ["marketing", "operational"].map((kind) =>
      prisma.notificationEventKind.aggregate({
        where: { kind },
        _min: { priority: true },
        _max: { priority: true },
      })
    )
  );
  assert.ok(offers._min.priority > others._max.priority, "6: every offer after all the rest");
  await assert.rejects(
    prisma.notificationEventKind.update({
      where: { eventType: "cart.abandoned" },
      data: { priority: 0 },
    }),
    "6: and the database keeps it so"
  );

  // 7 ─ the last of the day
  const offer = (name) =>
    queue(name, "cart.abandoned", {
      ...{ recipientKind: "customer", payload: { storeName: "متجر", items: [], cartUrl: "/c" } },
    });
  const reset = (name) => queue(name, "auth.password_reset", { storeId: null });
  resend.used = 79;
  await queue("before");
  await pass();
  assert.equal(arrived(resend, "before"), 1);
  resend.used = 80;
  await queue("eightieth");
  await pass();
  assert.equal(arrived(resend, "eightieth"), 1, "7: known from its own answer");
  const [stock, cart, password] = [
    await queue("stock"),
    await offer("cart"),
    await reset("password"),
  ];
  await pass();
  assert.deepEqual(await says(stock), ["retry_scheduled", "quota_deferred"]);
  assert.deepEqual(await says(cart), ["retry_scheduled", "quota_deferred"]);
  assert.deepEqual(await says(password), ["sent", "http_accepted"], "7: a password does not wait");
  const waiting = await read(stock);
  assert.deepEqual([waiting.nextAttemptAt.valueOf(), waiting.attemptCount], [midnight, 0]);
  const cartAt = (await read(cart)).nextAttemptAt.valueOf();
  assert.ok(cartAt >= midnight && cartAt < midnight + DAY / 4, "7: the offers after midnight");

  const both = new SecondSenderProvider(first, cloudflare);
  await queue("by-second");
  const [late, code] = [await offer("late"), await reset("code")];
  await pass(both);
  assert.deepEqual([arrived(resend, "by-second"), arrived(cloudflare, "by-second")], [0, 1]);
  assert.deepEqual([arrived(resend, "code"), arrived(cloudflare, "code")], [1, 0]);
  assert.equal((await read(late)).lastOutcome, "quota_deferred");
  assert.equal((await read(code)).status, "sent");

  // 8 ─ the day is spent
  resend.mode = "spent";
  const [unlucky, next] = [await reset("unlucky"), await reset("next")];
  await pass();
  assert.deepEqual(await says(unlucky), [
    "retry_scheduled",
    "http_failed:429:daily_quota_exceeded",
  ]);
  const wait = (await read(next)).nextAttemptAt.valueOf() - midnight;
  assert.ok(Math.abs(wait) < MINUTE, "8: asked again when the next day begins");

  // A new day, and then a plan that has none
  resend.mode = "up";
  resend.used = 1;
  await pass(first, midnight + MINUTE);
  assert.deepEqual(await says(stock), ["sent", "http_accepted"], "7: late, not lost");
  resend.used = 99;
  await reset("ninety-ninth");
  await pass();
  resend.used = null;
  await reset("paid");
  await pass();
  await queue("free");
  await pass();
  assert.equal(arrived(resend, "free"), 1, "7: no day, nothing kept");

  console.log(JSON.stringify({ suite: "mail-day", status: "passed" }));
} finally {
  await prisma.notificationOutbox.deleteMany();
  await resend.close();
  server.close();
  await prisma.$disconnect();
}
