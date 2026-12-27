/**
 * ق-549 — the first sender stops, and the same message goes from the second, once:
 *
 *   1. it refuses: a customer's code arrives from the second, the same code, and the row says who
 *      sent it; the owner is told that the second is the one sending;
 *   2. it does not answer in its time: the same, and the messages after it do not wait for it;
 *   3. it took the message and its answer was lost: the second is not asked;
 *   4. it says the message itself is wrong, or that it is still sending it: the second is not asked;
 *   5. both stop: tried again like any message, and it arrives once when one is back;
 *   6. a marketing message waits for the first; an address that returns mail waits for a person;
 *   7. without the second's settings there is no second.
 *
 * Run: pnpm mail:second
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { startMailProvider, startSecondSender } from "./helpers/mail-provider.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const testId = `second-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "second-sender-test-secret-only-not-for-production"
);
const { processOutboxBatch } = await import("../src/notifications/outbox-worker.ts");
const { resolveNotificationProvider } =
  await import("../src/notifications/notification-provider.ts");
const { mailCode } = await import("../src/services/phone-codes/mail.ts");
const { evaluateHealth } = await import("../src/services/platform-health.service.ts");

const [first, second] = await Promise.all([startMailProvider(), startSecondSender()]);
// The two companies, on loopback; the wait for an answer is a third of a second here.
const wire = globalThis.fetch;
const WAY = { "api.resend.com": first, "api.cloudflare.com": second };
globalThis.fetch = (input, init) => {
  const address = new URL(String(input));
  const company = WAY[address.hostname];
  if (!company) return wire(input, init);
  const signal = init.signal && AbortSignal.timeout(300);
  return wire(`${company.endpoint}${address.pathname}`, { ...init, signal });
};

const KEYS = {
  CODIQ_RESEND_API_KEY: "re_test_not_a_real_key_0000",
  CODIQ_CF_MAIL_API_TOKEN: "cf_test_not_a_real_token_0000",
  CODIQ_CF_MAIL_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
};
const ENV = { NODE_ENV: "production", CODIQ_MAIL_FROM: "كودك <no-reply@codiq.test>", ...KEYS };
const MINUTE = 60 * 1000;
const start = Date.now();
const at = (offset) => new Date(start + offset);

try {
  // The queue is shared by every suite, and this one counts what leaves it.
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE notification_outbox, storefront_rate_limits CASCADE"
  );
  const store = await merchantWithOneStore(request, prisma, {
    ...{ testId, tag: "a", phone: `+96477${String(start).slice(-8)}` },
    password: "SecondSender!2026",
  });
  await prisma.notificationOutbox.deleteMany();

  const mailer = resolveNotificationProvider(ENV);
  const addressOf = (name) => `${testId}.${name}@example.com`;
  const rowOf = (name) =>
    prisma.notificationOutbox.findFirstOrThrow({ where: { recipient: addressOf(name) } });
  const code = (name, digits) => mailCode({ storeId: store.id, to: addressOf(name), code: digits });
  const pass = (offset = 0) => processOutboxBatch(mailer, { now: at(MINUTE + offset) });
  const from = (company, name) => company.delivered.filter(({ to }) => to === addressOf(name));
  const arrivals = (name) => [from(first, name).length, from(second, name).length];
  const says = async (name) => {
    const { status, lastOutcome } = await rowOf(name);
    return [status, lastOutcome];
  };

  // 1 ─ the first refuses
  first.mode = "down";
  await code("refused", "481920");
  await pass();
  assert.deepEqual(await says("refused"), ["sent", "cloudflare_accepted"], "1: who sent it");
  assert.deepEqual(arrivals("refused"), [0, 1], "1: from the second, once");
  const [mail] = from(second, "refused");
  assert.match(mail.text, /رمزك هو 481920/, "1: the same code");
  assert.match(mail.subject, /^رمزك في /);
  assert.deepEqual(mail.from, { address: "no-reply@codiq.test", name: "كودك" });
  const [asked] = second.requests;
  assert.equal(
    asked.path,
    `/client/v4/accounts/${KEYS.CODIQ_CF_MAIL_ACCOUNT_ID}/email/sending/send`
  );
  assert.equal(asked.authorization, `Bearer ${KEYS.CODIQ_CF_MAIL_API_TOKEN}`);
  await pass(20 * MINUTE);
  assert.deepEqual(arrivals("refused"), [0, 1], "1: a sent message is not sent again");
  const told = (await evaluateHealth(at(2 * MINUTE))).find(({ kind }) => kind === "outbox_failing");
  assert.equal(told.failing, true, "1: the owner hears that the first is not sending");
  assert.match(told.detail, /المرسل الاحتياطي/);
  const later = await evaluateHealth(at(3 * 60 * MINUTE));
  assert.equal(later.find(({ kind }) => kind === "outbox_failing").failing, false);

  // 3 ─ it was taken, and the answer was lost
  first.mode = "cut once";
  await code("lost", "112233");
  const before = first.requests;
  await pass();
  assert.equal(first.requests - before, 2, "3: asked again with the same key");
  assert.deepEqual(await says("lost"), ["sent", "http_accepted"]);
  assert.deepEqual(arrivals("lost"), [1, 0], "3: the first had it: the second is not asked");

  // 4 ─ the message itself, or a message still in its hands
  first.mode = "refuse";
  await code("typo", "223344");
  await pass();
  assert.equal((await rowOf("typo")).status, "dead_letter");
  first.mode = "holding";
  await code("held", "334455");
  await pass();
  assert.equal((await rowOf("held")).status, "retry_scheduled");
  assert.deepEqual(
    [arrivals("typo"), arrivals("held")],
    [
      [0, 0],
      [0, 0],
    ],
    "4: not the second's"
  );
  await prisma.notificationOutbox.deleteMany();

  // 5 ─ both stop
  [first.mode, second.mode] = ["down", "down"];
  await code("both", "445566");
  await pass();
  const [status, why] = await says("both");
  assert.equal(status, "retry_scheduled");
  assert.match(why, /^mail_refused_twice:503.*503:authentication\.upstream$/);
  for (const key of Object.values(KEYS)) assert.ok(!why.includes(key), "no key in the reason");
  second.mode = "up";
  await pass(2 * MINUTE);
  await pass(4 * MINUTE);
  assert.deepEqual(arrivals("both"), [0, 1], "5: once, from the one that came back");

  // 6 ─ what the second does not take, and an address that returns mail
  const direct = { subject: "سلتك", body: "بقيت سلتك", key: `${testId}-m` };
  const marketing = await mailer.sendEmail({
    ...{ ...direct, to: addressOf("offer") },
    unsubscribe: "https://codiq.example/u/x",
  });
  assert.equal(marketing.ok, false);
  assert.deepEqual(arrivals("offer"), [0, 0], "6: a marketing message waits for the first");
  second.mode = "bounced";
  await code("gone", "556677");
  await pass();
  assert.deepEqual(await says("gone"), ["dead_letter", "cloudflare_returned"]);

  // 2 ─ no answer: last, because the first is then left alone for a minute
  [first.mode, second.mode] = ["silent", "up"];
  await code("slow", "667788");
  await code("next", "778899");
  const waited = first.requests;
  await pass();
  assert.deepEqual(
    [arrivals("slow"), arrivals("next")],
    [
      [0, 1],
      [0, 1],
    ]
  );
  assert.match(from(second, "slow")[0].text, /667788/);
  assert.equal(first.requests - waited, 2, "2: asked twice, and the next one does not wait for it");

  // 7 ─ no settings, no second
  const { CODIQ_CF_MAIL_ACCOUNT_ID: _account, ...half } = ENV;
  assert.equal(resolveNotificationProvider(half).name, "resend-email");
  assert.equal(resolveNotificationProvider({ ...ENV, CODIQ_DEMO_MODE: "true" }), null);
  const { CODIQ_RESEND_API_KEY: _key, ...alone } = ENV;
  assert.equal(resolveNotificationProvider(alone), null, "7: a second is not a first");

  console.log(JSON.stringify({ suite: "mail-second-sender", status: "passed" }));
} finally {
  globalThis.fetch = wire;
  await Promise.all([first.close(), second.close()]);
  await prisma.$disconnect();
  server.close();
}
