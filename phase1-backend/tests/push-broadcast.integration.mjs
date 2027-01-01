/**
 * ق-322 (third slice) — a store's message to the phones of its followers.
 *
 *   1. Without keys the store is told so (409), and nothing is recorded.
 *   2. The follower who said yes to offers hears it: the store's name as the title, its body,
 *      its market page as the link. The follower who did not, and a shopper who follows nobody,
 *      hear nothing; a follower whose three offers this week are spent hears nothing either.
 *   3. One broadcast a week per store (429); none outside 09:00–22:00 Baghdad (422).
 *   4. A shopper's three a week count deal hours and broadcasts together.
 *   5. The store's screen: how many followers it reaches, the next allowed date, the history.
 *   6. Staff without settings.manage and an API key are refused.
 *   7. A broadcast the server did not send is sent by the worker's sweep, once.
 *
 * Run: pnpm push:broadcast:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  browserKeys,
  decryptPush,
  startFakePushService,
  subscribeShopperPhone,
} from "./helpers/fake-push-service.mjs";
import { seedTestShopper } from "./helpers/market-shopper.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { putOnPlan } from "./helpers/plan-change.js";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the fake push service's own certificate
const testId = `pbc${Date.now().toString(36)}`;
const digits = String(Date.now() + 41).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const broadcast = await import("../src/modules/push-notifications/broadcast.ts");
const { claimOffers } = await import("../src/modules/push-notifications/offer-cap.ts");
const { generateVAPIDKeys } = await import("web-push");
await prisma.storefrontRateLimit.deleteMany({});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const push = await startFakePushService();
process.env.CODIQ_PUSH_TEST_HOST = push.host;
delete process.env.CODIQ_VAPID_PUBLIC_KEY;
delete process.env.CODIQ_VAPID_PRIVATE_KEY;

const keys = {
  fan: browserKeys(),
  quiet: browserKeys(),
  stranger: browserKeys(),
  full: browserKeys(),
};
const seenBy = (name) =>
  push.received
    .filter((r) => r.path === `/push/${name}`)
    .map((r) => decryptPush(r.body, keys[name]));
/** The most recent moment, at or before now, that was a given Baghdad hour (UTC+3). */
const lastBaghdad = (hour) => {
  const at = new Date();
  at.setUTCMinutes(0, 0, 0);
  while ((at.getUTCHours() + 3) % 24 !== hour) at.setUTCHours(at.getUTCHours() - 1);
  return at;
};
const finished = async (id) => {
  for (let tries = 0; tries < 100; tries += 1) {
    const row = await prisma.storePushBroadcast.findUniqueOrThrow({ where: { id } });
    if (row.finishedAt) return row;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("the broadcast never finished");
};

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, A2, B, staffA } = world;
  await putOnPlan(prisma, A.store.id, "pro"); // the first plan that sells this
  const path = (m) => `/merchant/stores/${m.store.slug}/push/broadcasts`;
  const shopper = (n) => seedTestShopper(prisma, `077${digits}${n}`.slice(0, 11));
  const [fan, quiet, stranger, full] = [
    await shopper(1),
    await shopper(2),
    await shopper(3),
    await shopper(4),
  ];
  const browser = (name, who, marketing) =>
    subscribeShopperPhone(prisma, push, keys, name, who, marketing);
  await browser("fan", fan, true);
  await browser("quiet", quiet, false);
  await browser("stranger", stranger, true);
  await browser("full", full, true);
  await prisma.shopperFollowedStore.createMany({
    data: [fan, quiet, full].map((who) => ({ shopperId: who.id, storeId: A.store.id })),
  });
  const weekAgo = (days) => new Date(Date.now() - days * 86_400_000);
  await prisma.shopperMarketingPush.createMany({
    data: [1, 2, 3].map((d) => ({ shopperId: full.id, source: "deal", sentAt: weekAgo(d) })),
  });

  // ── 1. no keys ──
  const off = await A.api.request(path(A), { method: "POST", body: { body: "عرض" } });
  assert.equal(off.status, 409, JSON.stringify(off.payload));
  assert.equal(off.payload.error.code, "PUSH_NOT_CONFIGURED");
  assert.equal(await prisma.storePushBroadcast.count({ where: { storeId: A.store.id } }), 0);
  const vapid = generateVAPIDKeys();
  process.env.CODIQ_VAPID_PUBLIC_KEY = vapid.publicKey;
  process.env.CODIQ_VAPID_PRIVATE_KEY = vapid.privateKey;

  // ── 2. who hears it ──
  const noon = lastBaghdad(12);
  const made = await broadcast.createBroadcast(A.store.id, A.merchantId, "خصم ٢٠٪ اليوم فقط", noon);
  const row = await finished(made.id);
  assert.deepEqual(seenBy("fan"), [
    {
      title: A.store.name,
      body: "خصم ٢٠٪ اليوم فقط",
      url: `/market/s/${A.store.slug}`,
      tag: `broadcast-${made.id}`,
    },
  ]);
  assert.equal(seenBy("quiet").length, 0, "follows, but no to offers");
  assert.equal(seenBy("stranger").length, 0, "yes to offers, but does not follow the store");
  assert.equal(seenBy("full").length, 0, "his three this week are spent");
  assert.equal(row.audience, 2, "fan and full said yes and follow");
  assert.equal(row.reached, 1);
  assert.equal(await prisma.shopperMarketingPush.count({ where: { shopperId: fan.id } }), 1);

  // ── 3. once a week; daytime only ──
  await assert.rejects(
    broadcast.createBroadcast(A.store.id, A.merchantId, "ثانٍ", new Date()),
    (error) => error.code === "PUSH_BROADCAST_WEEKLY" || error.code === "PUSH_QUIET_HOURS"
  );
  await assert.rejects(
    broadcast.createBroadcast(A.store.id, A.merchantId, "ثانٍ", lastBaghdad(15)),
    (error) => error.code === "PUSH_BROADCAST_WEEKLY" && error.status === 429
  );
  for (const hour of [22, 23, 3, 8]) {
    await assert.rejects(
      broadcast.createBroadcast(B.store.id, B.merchantId, "ليلاً", lastBaghdad(hour)),
      (error) => error.code === "PUSH_QUIET_HOURS" && error.status === 422,
      `hour ${hour}`
    );
  }
  assert.equal(await prisma.storePushBroadcast.count({ where: { storeId: B.store.id } }), 0);

  // ── 4. three a week, deals and broadcasts together ──
  const claim = async (source, now, id = randomUUID()) =>
    (await claimOffers(prisma, [fan.id], { source, id }, now)).has(fan.id);
  assert.equal(await claim("deal"), true);
  const third = randomUUID();
  assert.equal(await claim("deal", undefined, third), true);
  assert.equal(await claim("broadcast"), false, "the fourth is refused");
  const later = new Date(Date.now() + 8 * 86_400_000);
  assert.equal(
    await claim("deal", later, third),
    false,
    "a week on he has three again, but not for an offer he was told of"
  );
  assert.equal(await claim("deal", later), true);

  // ── 5. the store's screen ──
  const screen = await A.api.request(path(A));
  assert.equal(screen.status, 200, JSON.stringify(screen.payload));
  assert.equal(screen.payload.storeSlug, A.store.slug);
  assert.equal(screen.payload.audience, 2);
  assert.equal(screen.payload.on, true);
  assert.deepEqual(screen.payload.hours, { from: 9, to: 22 });
  assert.equal(
    new Date(screen.payload.nextAllowedAt).getTime(),
    noon.getTime() + 7 * 86_400_000,
    "a week after the last"
  );
  assert.equal(screen.payload.broadcasts[0].reached, 1);
  const tooLong = await A.api.request(path(A), { method: "POST", body: { body: "x".repeat(121) } });
  assert.equal(tooLong.status, 422, JSON.stringify(tooLong.payload));

  // ── 6. who may ──
  const staff = await staffA.request(path(A));
  assert.equal(staff.status, 403, "store staff do not hold settings.manage");
  const keyMade = await A.api.request(`/merchant/stores/${A.store.slug}/api-keys`, {
    method: "POST",
    body: { name: "push" },
  });
  const withKey = await fetch(`${base}${path(A)}`, {
    headers: { authorization: `Bearer ${keyMade.payload.secret}` },
  });
  assert.equal(withKey.status, 403, "an API key cannot reach the followers");

  // The route itself, at whatever hour this runs: sent by day, refused at night.
  const now = await B.api.request(path(B), { method: "POST", body: { body: "أهلاً بكم" } });
  const hour = (new Date().getUTCHours() + 3) % 24;
  if (hour >= 9 && hour < 22) {
    assert.equal(now.status, 202, JSON.stringify(now.payload));
    await finished(now.payload.broadcast.id);
  } else {
    assert.equal(now.status, 422, JSON.stringify(now.payload));
    assert.equal(now.payload.error.code, "PUSH_QUIET_HOURS");
  }

  // ── 7. the sweep ──
  const day = lastBaghdad(12);
  const stranded = await prisma.storePushBroadcast.create({
    data: {
      storeId: A2.store.id,
      createdBy: A.merchantId,
      body: "منسيّ",
      createdAt: new Date(day.getTime() - 15 * 60_000),
    },
  });
  assert.deepEqual(await broadcast.broadcastSweepJob(day), { sent: 1 });
  assert.ok(
    (await prisma.storePushBroadcast.findUniqueOrThrow({ where: { id: stranded.id } })).finishedAt
  );
  assert.deepEqual(await broadcast.broadcastSweepJob(day), { sent: 0 }, "once");
  console.log("push-broadcast.integration OK");
} finally {
  await prisma.pushSubscription.deleteMany({
    where: { endpoint: { startsWith: `https://${push.host}/` } },
  });
  await world?.unlist();
  await push.close();
  server.close();
  await prisma.$disconnect();
}
