/**
 * ق-527 — what mails the platform's owner: a fault of the server's own, a backup that is late, and
 * a sign-in to his account or his team's from a device never seen there. (The mail when the whole
 * platform is down is platform-watch.acceptance.mjs: it is sent from outside.)
 *
 * Run: pnpm platform-alerts:test
 */
import assert from "node:assert/strict";
import express from "express";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { FakeNotificationProvider } from "./helpers/fake-notification-provider.ts";
import { startTestApi } from "./helpers/json-app.mjs";
import { sentryReceiver } from "./helpers/sentry-receiver.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { prisma, base, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "platform-alerts-test-secret-only-not-for-production"
);
const { runHealthWatch } = await import("../src/services/platform-health.service.ts");
const { flushFaults, noteFault } = await import("../src/services/platform-faults.ts");
const { initSentry } = await import("../src/observability/sentry.ts");
const { recordBackup } = await import("../src/backup/backup-record.ts");
const { errorHandler } = await import("../src/http/errors.ts");
const { accountMessage } = await import("../src/notifications/account-message.ts");
const { createPasswordHash } = await import("../src/auth/identity.ts");

const run = `alerts${Date.now().toString(36)}`;
const HOUR = 60 * 60 * 1000;
const PASSWORD = "PlatformAlerts!2026";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const clean = async () => {
  await prisma.platformHealthAlert.deleteMany();
  await prisma.platformFaultHour.deleteMany();
  await prisma.platformBackup.deleteMany();
  await prisma.$executeRawUnsafe("TRUNCATE TABLE notification_outbox CASCADE");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
};

try {
  await clean();
  const email = `${run}@codiq.test`;
  const account = { email, password: PASSWORD, displayName: "المالك" };
  const registered = await request("/auth/platform/register", { method: "POST", body: account });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const watch = async (now) => {
    const provider = new FakeNotificationProvider();
    const result = await runHealthWatch(provider, now);
    return { ...result, mail: provider.sent.find((sent) => sent.to === email) };
  };

  // ── 1. a fault the server did not foresee ────────────────────────────────
  assert.deepEqual((await watch()).opened, [], "nothing is wrong: nothing is said");
  const broken = express();
  broken.get("/orders/:orderId", () => {
    throw new Error("secret words of the fault");
  });
  broken.use(errorHandler);
  const faultyServer = broken.listen(0);
  const at = `http://127.0.0.1:${faultyServer.address().port}/orders/42`;
  assert.deepEqual([(await fetch(at)).status, (await fetch(at)).status], [500, 500]);
  faultyServer.close();
  noteFault("job:trial-expiry");
  await flushFaults();
  assert.equal((await prisma.platformFaultHour.findFirstOrThrow()).faults, 3);
  const faulty = await watch();
  assert.deepEqual(faulty.opened, ["server_faults"]);
  assert.match(faulty.mail.subject, /خلل/);
  assert.match(faulty.mail.body, /3/);
  assert.match(faulty.mail.body, /job:trial-expiry/, "where the last one was, for the programmer");
  assert.doesNotMatch(faulty.mail.body, /secret words/, "never the fault's own text");
  assert.deepEqual((await watch()).stillOpen, ["server_faults"], "said once");
  assert.deepEqual((await watch(new Date(Date.now() + 8 * HOUR))).resolved, ["server_faults"]);

  // ق-577: an alert no mail could carry goes out by the other road, and says which it was.
  const refusing = { sendEmail: async () => ({ ok: false, outcome: "http_500", retryable: true }) };
  for (const provider of [refusing, null]) {
    const outside = await sentryReceiver();
    initSentry({ SENTRY_DSN: outside.dsn, CODIQ_ENVIRONMENT: "production" });
    const unsaid = await runHealthWatch(provider);
    assert.deepEqual([unsaid.opened, unsaid.notified], [["server_faults"], 0]);
    const told = await outside.arrived((fault) => fault.tags.place?.startsWith("alert:"));
    assert.match(told.exception.values[0].value, /لم يصل بالبريد: .*خلل/);
    assert.ok(!JSON.stringify(told).includes(email), "and no address");
    outside.close();
    await prisma.platformHealthAlert.deleteMany();
  }
  assert.equal(initSentry({}), false);

  // ── 2. a backup that is late ─────────────────────────────────────────────
  await prisma.platformFaultHour.deleteMany();
  await recordBackup(prisma, { finishedAt: new Date(Date.now() - 5 * HOUR), bytes: 1000 });
  assert.deepEqual((await watch()).opened, [], "one copy every six hours: five hours is in time");
  const late = await watch(new Date(Date.now() + 9 * HOUR));
  assert.deepEqual(late.opened, ["backup_late"]);
  assert.match(late.mail.subject, /النسخة الاحتياطية/);
  await recordBackup(prisma, { finishedAt: new Date(), bytes: 1000 });
  assert.deepEqual((await watch()).resolved, ["backup_late"], "the next copy ends it");

  // A deployed platform that never made one says so, once it has had the time to.
  await prisma.platformBackup.deleteMany();
  assert.deepEqual((await watch()).opened, [], "not a deployed platform: no copy is expected");
  const mode = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const never = await watch(new Date(Date.now() + 14 * HOUR));
  process.env.NODE_ENV = mode;
  assert.deepEqual(never.opened, ["backup_late"]);

  // ── 3. a sign-in from a device never seen ────────────────────────────────
  const notices = async (recipient) =>
    (
      await prisma.notificationOutbox.findMany({
        where: { recipient, eventType: "account.security_notice" },
        orderBy: { createdAt: "asc" },
      })
    ).map((row) => ({ ...row.payload, ...accountMessage(row.eventType, row.payload) }));
  const signIn = (browser, who, agent = CHROME, password = PASSWORD) =>
    browser.request(who.path, {
      method: "POST",
      body: { email: who.email, password },
      headers: { "user-agent": agent },
    });
  const owner = { email, path: "/auth/platform/login" };
  const desk = cookieBrowser(base);
  assert.equal((await signIn(desk, owner)).status, 200);
  assert.equal((await notices(email)).length, 1);
  assert.equal((await signIn(desk, owner)).status, 200);
  assert.equal((await notices(email)).length, 1, "the same browser is known");
  const phone = cookieBrowser(base);
  assert.equal((await signIn(phone, owner, IPHONE, "wrong password")).status, 401);
  assert.equal((await notices(email)).length, 1, "a wrong password signs nobody in");
  assert.equal((await signIn(phone, owner, IPHONE)).status, 200);
  const [, second] = await notices(email);
  assert.match(second.subject, /جهاز جديد/);
  assert.match(second.body, /سفاري على آيفون/);

  // His team: the member hears of it, and so does the owner, by name.
  const staff = { email: `${run}.staff@codiq.test`, path: "/auth/platform/staff/login" };
  await prisma.platformStaff.create({
    data: {
      email: staff.email,
      passwordHash: await createPasswordHash(PASSWORD),
      displayName: "سارة من الدعم",
      roleCode: "supervisor",
    },
  });
  // The owner's own browser: known for him, new for her account.
  assert.equal((await signIn(desk, staff)).status, 200);
  assert.equal((await notices(staff.email)).length, 1);
  const told = (await notices(email)).at(-1);
  assert.match(told.subject, /سارة من الدعم/);
  assert.match(told.body, /كروم على ويندوز/);
  assert.equal((await signIn(desk, staff)).status, 200);
  assert.equal((await signIn(desk, owner)).status, 200);
  assert.equal((await notices(email)).length, 3, "both are known on this browser now");
  const stored = await prisma.platformKnownDevice.findMany();
  assert.ok(stored.length >= 3);
  const token = desk.cookie("codiq_device") ?? desk.cookie("__Host-codiq_device");
  assert.ok(token && stored.every((row) => row.deviceHash !== token), "only its hash is kept");

  console.log(JSON.stringify({ suite: "platform-alerts", status: "passed" }));
} finally {
  await clean();
  server.close();
  await prisma.$disconnect();
}
