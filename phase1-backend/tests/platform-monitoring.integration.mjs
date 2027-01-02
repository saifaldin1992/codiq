/**
 * ق-529 — the owner's monitoring: the light and its colours, a fault with its place and its stores,
 * what is told to the merchants, wrong sign-ins by account, the open devices, and his alerts.
 *
 * Run: pnpm platform-monitoring:test
 */
import assert from "node:assert/strict";
import express from "express";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { FakeNotificationProvider } from "./helpers/fake-notification-provider.ts";
import { startTestApi } from "./helpers/json-app.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const { prisma, base, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "platform-monitoring-secret-only-not-for-production"
);
const { runHealthWatch } = await import("../src/services/platform-health.service.ts");
const { flushFaults, noteFault } = await import("../src/services/platform-faults.ts");
const { partOf, stoppedStep } = await import("../src/services/platform-fault-log.ts");
const { sweepOperationalRetention } = await import("../src/services/retention-job.ts");
const { errorHandler } = await import("../src/http/errors.ts");
const { createPasswordHash } = await import("../src/auth/identity.ts");

const run = `mon${Date.now().toString(36)}`;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const PASSWORD = "PlatformMonitoring!2026";
const WRONG = "not-the-password-9431";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const startedAt = new Date();
const realFetch = globalThis.fetch;
const clean = async () => {
  await prisma.platformHealthAlert.deleteMany();
  await prisma.platformAlertLog.deleteMany();
  await prisma.platformFaultHour.deleteMany();
  await prisma.platformFault.deleteMany();
  await prisma.platformSignInTry.deleteMany();
  await prisma.platformHeartbeat.deleteMany();
  await prisma.platformBackup.deleteMany();
  await prisma.incident.updateMany({
    where: { status: { not: "resolved" } },
    data: { status: "resolved", resolvedAt: new Date() },
  });
  await prisma.$executeRawUnsafe("TRUNCATE TABLE notification_outbox CASCADE");
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
};

try {
  await clean();
  // Whatever an earlier suite left signed in.
  const revokedAt = new Date();
  await prisma.platformOwnerSession.updateMany({ data: { revokedAt } });
  await prisma.platformStaffSession.updateMany({ data: { revokedAt } });
  const email = `${run}@codiq.test`;
  const account = { email, password: PASSWORD, displayName: "المالك" };
  assert.equal(
    (await request("/auth/platform/register", { method: "POST", body: account })).status,
    201
  );
  const desk = cookieBrowser(base);
  const send = (browser, path, method = "GET", body = undefined, headers = {}) =>
    browser.request(path, { method, body, headers: { "user-agent": CHROME, ...headers } });
  const ok = async (path, method, body, status = 200) => {
    const answer = await send(desk, `/platform/monitoring/${path}`, method, body);
    assert.equal(answer.status, status, `${path}: ${JSON.stringify(answer.payload)}`);
    return answer.payload;
  };
  const signIn = (browser, path, who, password = PASSWORD) =>
    send(browser, path, "POST", { ...who, password });
  const OWNER_DOOR = "/auth/platform/login";
  assert.equal((await signIn(desk, OWNER_DOOR, { email })).status, 200);

  const slugs = [1, 2].map((n) => `${run}-shop-${n}`);
  for (const [i, slug] of slugs.entries())
    await prisma.merchant.create({
      data: {
        email: `${run}.shop${i + 1}@codiq.test`,
        passwordHash: await createPasswordHash(PASSWORD),
        businessName: `متجر المراقبة ${i + 1}`,
        stores: { create: { name: `متجر المراقبة ${i + 1}`, slug, defaultSubdomain: slug } },
      },
    });
  const light = async () => (await ok("light")).light;
  const status = async () => (await ok("status")).status;

  // ── 1. where a fault is, and whether it stops a sale ─────────────────────
  for (const [place, part, step] of [
    ["POST /store/:storeSlug/checkout/guest", "shop", "checkout"],
    ["GET /store/:storeSlug/public-config", "shop", "pages"],
    ["POST /market/cart/items", "market", "cart"],
    ["GET /market/search/suggest", "search", null],
    ["POST /auth/merchant/login", "desk", "entry"],
    ["GET /merchant/session", "desk", "entry"],
    ["GET /merchant/stores/:storeSlug/orders", "desk", null],
    ["GET /merchant/stores/:storeSlug/pos/products", "till", null],
    ["job:trial-expiry", "jobs", null],
    ["GET /platform/overview", "office", null],
  ])
    assert.deepEqual([partOf(place), stoppedStep(place)], [part, step], place);

  // ── 2. green, then a real fault in two stores turns it red ───────────────
  assert.equal((await light()).colour, "green");
  const broken = express();
  broken.post("/store/:storeSlug/checkout", () => {
    throw new Error("secret words of the fault");
  });
  broken.use(errorHandler);
  const faulty = broken.listen(0);
  const buy = (slug) =>
    realFetch(`http://127.0.0.1:${faulty.address().port}/store/${slug}/checkout`, {
      method: "POST",
    });
  await buy(slugs[0]);
  await flushFaults();
  assert.equal((await light()).colour, "green", "once may be a passing thing");
  await buy(slugs[0]);
  await buy(slugs[1]);
  await flushFaults();
  faulty.close();
  const red = await light();
  assert.equal(red.colour, "red");
  assert.deepEqual(red.about, { kind: "fault", part: "shop", step: "checkout", storeCount: 2 });
  let now = await status();
  assert.equal(now.cases.length, 1);
  const [fault] = now.cases;
  assert.deepEqual([fault.times, fault.storeCount], [3, 2]);
  assert.deepEqual(
    fault.stores.map((store) => [store.slug, store.times, store.status]),
    [
      [slugs[0], 2, "active"],
      [slugs[1], 1, "active"],
    ]
  );
  assert.equal(fault.place, "POST /store/:storeSlug/checkout");
  assert.ok(!JSON.stringify(now).includes("secret words"), "never the fault's own text");

  // ── 3. one that does not stop a sale is yellow ───────────────────────────
  for (let i = 0; i < 3; i += 1) noteFault("GET /merchant/stores/:storeSlug/orders", "r", slugs[0]);
  await flushFaults();
  now = await status();
  assert.deepEqual(
    now.cases.map((one) => one.colour),
    ["red", "yellow"],
    "the worst first"
  );

  // ── 4. told to the merchants by his press, and that it is over ───────────
  const publicStatus = async () => (await request("/public/status")).payload;
  assert.ok(!JSON.stringify(await publicStatus()).includes(`نعمل على إصلاحه ${run}`));
  const words = {
    subject: fault.subject,
    title: "السلة لا تكتمل",
    message: `خلل، ونعمل على إصلاحه ${run}.`,
  };
  now = (await ok("announcements", "POST", words, 201)).status;
  assert.equal(now.announced.length, 1);
  assert.equal(now.announced[0].subject, fault.subject);
  assert.ok(JSON.stringify(await publicStatus()).includes(`نعمل على إصلاحه ${run}`));
  const twice = await send(desk, "/platform/monitoring/announcements", "POST", words);
  assert.equal(twice.payload.error.code, "FAULT_ANNOUNCED");
  // Half an hour of quiet ends the fault by itself; the merchants still wait for his word.
  await prisma.platformFault.updateMany({
    data: {
      openedAt: new Date(Date.now() - 50 * MINUTE),
      lastAt: new Date(Date.now() - 31 * MINUTE),
    },
  });
  now = await status();
  assert.deepEqual([now.colour, now.cases.length, now.ended.length], ["green", 0, 2]);
  assert.deepEqual(now.ended.map((one) => one.step).sort(), ["checkout", null]);
  assert.equal(now.announced.length, 1);
  const gone = await send(desk, "/platform/monitoring/announcements", "POST", words);
  assert.equal(gone.payload.error.code, "FAULT_OVER");
  const { id: incidentId } = now.announced[0];
  now = (await ok(`announcements/${incidentId}/over`, "POST", { message: "انتهى الخلل." })).status;
  assert.equal(now.announced.length, 0);
  assert.equal(
    (await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).status,
    "resolved"
  );
  // The same place again is a new fault.
  for (let i = 0; i < 3; i += 1) noteFault(fault.place, "r2", slugs[1]);
  await flushFaults();
  now = await status();
  assert.deepEqual([now.colour, now.cases[0].times, now.cases[0].storeCount], ["red", 3, 1]);
  assert.notEqual(now.cases[0].subject, fault.subject);
  await prisma.platformFault.deleteMany();
  await prisma.platformFaultHour.deleteMany();

  // ── 5. a watcher that went quiet, and a late backup ──────────────────────
  await send(desk, "/ready");
  assert.equal(await prisma.platformHeartbeat.count(), 0, "a visitor is not the watch");
  await send(desk, "/ready", "GET", undefined, { "x-codiq-watch": "1" });
  assert.equal((await light()).colour, "green");
  assert.ok((await light()).checkedAt);
  await prisma.platformHeartbeat.update({
    where: { kind: "watch" },
    data: { beatAt: new Date(Date.now() - 74 * MINUTE) },
  });
  assert.equal((await light()).colour, "green", "one call of the clock may be missed (ق-574)");
  await prisma.platformHeartbeat.update({
    where: { kind: "watch" },
    data: { beatAt: new Date(Date.now() - 76 * MINUTE) },
  });
  assert.deepEqual([(await light()).colour, (await light()).late], ["yellow", "watch"]);
  await prisma.platformHeartbeat.deleteMany();
  await prisma.platformBackup.create({
    data: { finishedAt: new Date(Date.now() - 14 * HOUR), bytes: 10n },
  });
  assert.deepEqual((await light()).about, {
    kind: "backup_late",
    part: "copy",
    step: null,
    storeCount: 0,
  });
  await prisma.platformBackup.deleteMany();

  // ── 6. wrong sign-ins: whose, how many, and never what was typed ─────────
  const member = { email: `${run}.staff@codiq.test`, displayName: "علي المحاسب" };
  const { id: staffId } = await prisma.platformStaff.create({
    data: { ...member, roleCode: "accountant", passwordHash: await createPasswordHash(PASSWORD) },
  });
  const STAFF_DOOR = "/auth/platform/staff/login";
  const stranger = cookieBrowser(base);
  assert.equal((await signIn(stranger, OWNER_DOOR, { email }, WRONG)).status, 401);
  for (let i = 0; i < 3; i += 1)
    assert.equal((await signIn(stranger, STAFF_DOOR, { email: member.email }, WRONG)).status, 401);
  const shopper = { identifier: `${run}.shop1@codiq.test` };
  for (let i = 0; i < 2; i += 1)
    assert.equal((await signIn(stranger, "/auth/merchant/login", shopper, WRONG)).status, 401);
  const nobody = { identifier: `${run}.nobody@codiq.test` };
  assert.equal((await signIn(stranger, "/auth/merchant/login", nobody, WRONG)).status, 401);
  let signIns = (await ok("sign-ins")).signIns;
  assert.deepEqual([signIns.day.tries, signIns.day.stopped], [7, 0]);
  assert.deepEqual(
    signIns.accounts.map((row) => [row.accountKind, row.name, row.tries]),
    [
      ["platform_staff", "علي المحاسب", 3],
      ["merchant", "متجر المراقبة 1", 2],
      ["merchant", null, 1],
      ["platform_owner", "المالك", 1],
    ]
  );
  assert.equal(signIns.accounts[0].device, "كروم على ويندوز");
  assert.equal((await ok("sign-ins?who=mine")).signIns.accounts.length, 2);
  assert.equal((await ok("sign-ins?who=shops")).signIns.accounts.length, 2);
  const kept = JSON.stringify(await prisma.platformSignInTry.findMany());
  assert.ok(!kept.includes(WRONG) && !kept.includes("nobody"), "nor an address that is nobody's");
  assert.equal(await prisma.platformSignInTry.count(), 4, "one row an hour, whatever the number");

  // ── 7. many of them on his team's account: one mail, unless he turned it off ─
  const watch = async (at) => {
    // The new-device mails wait in the queue, and a later clock would call it stalled.
    await prisma.$executeRawUnsafe("TRUNCATE TABLE notification_outbox CASCADE");
    const provider = new FakeNotificationProvider();
    const result = await runHealthWatch(provider, at);
    return { ...result, mail: provider.sent.filter((sent) => sent.to === email) };
  };
  assert.deepEqual((await watch()).opened, []);
  assert.ok(await prisma.platformHeartbeat.findUnique({ where: { kind: "jobs" } }));
  for (let i = 0; i < 28; i += 1)
    await signIn(stranger, STAFF_DOOR, { email: member.email }, WRONG);
  signIns = (await ok("sign-ins")).signIns;
  assert.deepEqual([signIns.accounts[0].tries, signIns.accounts[0].blocked], [31, true]);
  assert.equal(signIns.day.stopped, 1);
  const many = await watch();
  assert.deepEqual(many.opened, ["sign_in_tries"]);
  assert.match(many.mail[0].body, /31/);
  assert.equal((await watch()).mail.length, 0, "said once");
  const over = await watch(new Date(Date.now() + 2 * HOUR));
  assert.deepEqual([over.resolved, over.mail.length], [["sign_in_tries"], 1]);
  let alerts = (await ok("alerts")).alerts;
  assert.equal(alerts.email, email);
  assert.ok(Object.values(alerts.on).every(Boolean), "every one is sent until he turns it off");
  alerts = (await ok("alerts", "PUT", { kind: "tries", on: false })).alerts;
  assert.equal(alerts.on.tries, false);
  const silent = await watch();
  assert.deepEqual([silent.opened, silent.mail.length], [["sign_in_tries"], 0]);
  alerts = (await ok("alerts")).alerts;
  assert.equal(
    alerts.log.filter((row) => row.kind === "sign_in_tries").length,
    2,
    "kept all the same"
  );
  assert.deepEqual(
    alerts.log.filter((row) => row.kind === "sign_in_tries").map((row) => row.closedAt === null),
    [true, false]
  );
  await ok("alerts", "PUT", { kind: "tries", on: true });
  await ok("alerts", "PUT", { kind: "back", on: false });
  assert.equal((await watch(new Date(Date.now() + 2 * HOUR))).mail.length, 0, "nor its end");
  for (const kind of ["down", "device"]) {
    const refused = await send(desk, "/platform/monitoring/alerts", "PUT", { kind, on: false });
    assert.equal(refused.status, 422, `${kind} is always sent`);
  }

  // ── 8. a test mail ───────────────────────────────────────────────────────
  const noMail = await send(desk, "/platform/monitoring/alerts/test", "POST", {});
  assert.equal(noMail.payload.error.code, "MAIL_NOT_SET");
  const mailed = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://api.resend.com")) return realFetch(url, init);
    mailed.push(JSON.parse(init.body));
    return Response.json({ id: "test" });
  };
  process.env.CODIQ_RESEND_API_KEY = "re_test_only";
  process.env.CODIQ_MAIL_FROM = "codiq@codiq.test";
  await ok("alerts/test", "POST", {}, 204);
  delete process.env.CODIQ_RESEND_API_KEY;
  assert.deepEqual([mailed.length, [mailed[0].to].flat()], [1, [email]]);

  // ── 9. the open devices, and ending them ─────────────────────────────────
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const phone = cookieBrowser(base);
  const ali = cookieBrowser(base);
  assert.equal((await signIn(phone, OWNER_DOOR, { email })).status, 200);
  assert.equal((await signIn(ali, STAFF_DOOR, { email: member.email })).status, 200);
  signIns = (await ok("sign-ins")).signIns;
  assert.equal(signIns.day.newDevices, 3);
  const mine = signIns.devices.find((row) => row.current);
  const others = signIns.devices.filter((row) => !row.current);
  assert.equal(signIns.devices[0], mine, "his own first");
  assert.deepEqual(others.map((row) => row.name).sort(), [null, "علي المحاسب"].sort());
  const own = await send(desk, `/platform/monitoring/devices/${mine.id}/end`, "POST", {});
  assert.equal(own.payload.error.code, "OWN_DEVICE");
  const his = others.find((row) => row.name);
  assert.equal((await send(ali, "/auth/sessions")).status, 200);
  assert.deepEqual(await ok(`devices/${his.id}/end`, "POST", {}), { ended: 1 });
  assert.equal((await send(ali, "/auth/sessions")).status, 401);
  assert.equal((await signIn(ali, STAFF_DOOR, { email: member.email })).status, 200);
  assert.deepEqual(await ok("devices/end-others", "POST", {}), { ended: 2 });
  assert.equal((await send(phone, "/auth/sessions")).status, 401);
  assert.equal((await ok("sign-ins")).signIns.devices.length, 1);
  assert.equal(
    await prisma.platformAuditEvent.count({
      where: { action: "platform_devices_ended", createdAt: { gte: startedAt } },
    }),
    2
  );

  // ── 10. the owner's alone ────────────────────────────────────────────────
  assert.equal((await signIn(ali, STAFF_DOOR, { email: member.email })).status, 200);
  for (const path of ["light", "status", "sign-ins", "alerts"]) {
    assert.equal((await send(cookieBrowser(base), `/platform/monitoring/${path}`)).status, 401);
    assert.equal((await send(ali, `/platform/monitoring/${path}`)).status, 403, path);
  }

  // ── 11. ninety days, and no longer ───────────────────────────────────────
  const old = new Date(Date.now() - 91 * 24 * HOUR);
  await prisma.platformSignInTry.updateMany({
    where: { accountId: staffId },
    data: { lastAt: old },
  });
  await sweepOperationalRetention();
  assert.equal(await prisma.platformSignInTry.count({ where: { accountId: staffId } }), 0);
  assert.ok((await prisma.platformSignInTry.count()) > 0);

  console.log(JSON.stringify({ suite: "platform-monitoring", status: "passed" }));
} finally {
  globalThis.fetch = realFetch;
  await clean();
  server.close();
  await prisma.$disconnect();
}
