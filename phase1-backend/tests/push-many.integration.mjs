/**
 * ق-558 — an offer to many followers: sent to twenty phones at a time, and finished by another
 * server when the one sending it stops.
 *
 *   1. A hundred and thirty followers: every phone hears it once, never more than twenty
 *      requests at a time, and more than one.
 *   2. The server stopped after thirty were told: the sweep tells the other hundred, and the
 *      thirty nothing. «وصل» counts all of them. A second sweep finds nothing to do.
 *   3. One still being sent is left to its sender; one a day old is no longer news; none goes
 *      out at night.
 *   4. The same for a deal hour that is running; its follower of two phones hears it on both.
 *
 * Run: pnpm push:many:test
 */
import assert from "node:assert/strict";
import { browserKeys } from "./helpers/fake-push-service.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { startRawSelfSignedServer } from "./helpers/self-signed-https.mjs";
import { testDatabase } from "./helpers/web-server.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the fake push service's own certificate
const testId = `pmany${Date.now().toString(36)}`;
const digits = String(Date.now() + 57).slice(-7);
const { prisma } = await testDatabase();
const { createApp } = await import("../src/http/app.ts");
const broadcasts = await import("../src/modules/push-notifications/broadcast.ts");
const { announceStartedDeals } = await import("../src/modules/push-notifications/deal-start.ts");
const { generateVAPIDKeys } = await import("web-push");
const vapid = generateVAPIDKeys();
process.env.CODIQ_VAPID_PUBLIC_KEY = vapid.publicKey;
process.env.CODIQ_VAPID_PRIVATE_KEY = vapid.privateKey;

/** A push service that takes 40 ms to answer, and knows how many it was answering at once. */
const heard = new Map();
let open = 0;
let most = 0;
const push = await startRawSelfSignedServer((request, response) => {
  open += 1;
  most = Math.max(most, open);
  heard.set(request.url, (heard.get(request.url) ?? 0) + 1);
  request.resume();
  setTimeout(() => {
    open -= 1;
    response.writeHead(201).end();
  }, 40);
});
process.env.CODIQ_PUSH_TEST_HOST = push.host;
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));

const FOLLOWERS = 130;
const MINUTE = 60_000;
const ago = (now, minutes) => new Date(now.getTime() - minutes * MINUTE);
/** Today or yesterday at a Baghdad hour (UTC+3), whatever the hour this runs. */
const baghdad = (hour) => {
  const at = new Date();
  at.setUTCHours(hour - 3, 0, 0, 0);
  return at;
};

/** Followers of `store` who said yes to offers, each with one phone: their ids, in order. */
async function followers(store, label, count) {
  const keys = browserKeys();
  const made = await prisma.shopper.createManyAndReturn({
    data: Array.from({ length: count }, (_, n) => ({
      phoneNormalized: `+96477${label}${digits.slice(-4)}${String(n).padStart(3, "0")}`,
      fullName: `متابع ${n}`,
    })),
    select: { id: true },
  });
  const ids = made.map((row) => row.id);
  await prisma.shopperFollowedStore.createMany({
    data: ids.map((shopperId) => ({ shopperId, storeId: store.id })),
  });
  await prisma.pushSubscription.createMany({
    data: ids.map((shopperId) => ({
      shopperId,
      endpoint: `https://${push.host}/push/${shopperId}`,
      p256dh: keys.p256dh,
      authKey: keys.authKey,
      marketing: true,
    })),
  });
  return ids;
}
const times = (ids) => ids.map((id) => heard.get(`/push/${id}`) ?? 0);
const all = (ids, n) => assert.deepEqual([...new Set(times(ids))], [n]);

let world;
const campaigns = [];
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, B } = world;
  const broadcast = (data) =>
    prisma.storePushBroadcast.create({
      data: { storeId: A.store.id, createdBy: A.merchantId, body: "عرض", ...data },
    });

  // ── 1. many at once, no more than twenty ──
  const fans = await followers(A.store, "1", FOLLOWERS);
  const whole = await broadcast({});
  assert.deepEqual(await broadcasts.sendBroadcast(whole.id), {
    audience: FOLLOWERS,
    reached: FOLLOWERS,
  });
  all(fans, 1);
  assert.ok(most > 1 && most <= 20, `${most} requests at a time`);

  // ── 2. stopped after thirty ──
  const noon = baghdad(12);
  const told = fans.slice(0, 30);
  const stopped = await broadcast({
    createdAt: ago(noon, 30),
    startedAt: ago(noon, 10),
    reached: told.length,
  });
  await prisma.shopperMarketingPush.createMany({
    data: told.map((shopperId) => ({ shopperId, source: "broadcast", offerId: stopped.id })),
  });
  heard.clear();

  // ── 3. left alone: another's, old news, and the night ──
  const another = await broadcast({ createdAt: ago(noon, 30), startedAt: ago(noon, 1) });
  const old = await broadcast({ createdAt: ago(noon, 25 * 60), startedAt: ago(noon, 24 * 60) });
  assert.deepEqual(await broadcasts.broadcastSweepJob(baghdad(23)), { sent: 0 }, "not at night");
  assert.equal(heard.size, 0);

  assert.deepEqual(await broadcasts.broadcastSweepJob(noon), { sent: 1 });
  all(told, 0);
  all(fans.slice(30), 1);
  const row = await prisma.storePushBroadcast.findUniqueOrThrow({ where: { id: stopped.id } });
  assert.ok(row.finishedAt);
  assert.deepEqual([row.audience, row.reached], [FOLLOWERS, FOLLOWERS]);
  assert.deepEqual(await broadcasts.broadcastSweepJob(noon), { sent: 0 });
  const left = { where: { id: { in: [another.id, old.id] }, finishedAt: null } };
  assert.equal(await prisma.storePushBroadcast.count(left), 2);

  // ── 4. a deal hour ──
  const buyers = await followers(B.store, "2", 30);
  const keys = browserKeys();
  const second = `https://${push.host}/push/second-phone`;
  await prisma.pushSubscription.create({
    data: {
      shopperId: buyers[29],
      endpoint: second,
      p256dh: keys.p256dh,
      authKey: keys.authKey,
      marketing: true,
    },
  });
  const now = new Date();
  const campaign = await prisma.marketCampaign.create({
    data: {
      slug: testId,
      title: "حملة",
      startsAt: ago(now, 60),
      endsAt: ago(now, -120),
      isPublished: true,
    },
  });
  campaigns.push(campaign.id);
  const deal = { storeId: B.store.id, productId: B.product.id, percentOff: 20, status: "approved" };
  const slot = await prisma.marketDealSlot.create({
    data: {
      campaignId: campaign.id,
      startsAt: ago(now, 20),
      endsAt: ago(now, -40),
      pushAnnouncedAt: ago(now, 10),
      deals: { create: [deal] },
    },
  });
  await prisma.shopperMarketingPush.createMany({
    data: buyers.slice(0, 10).map((shopperId) => ({ shopperId, source: "deal", offerId: slot.id })),
  });
  heard.clear();
  assert.deepEqual(await announceStartedDeals(now), { slots: 1, shoppers: 20 });
  all(buyers.slice(0, 10), 0);
  all(buyers.slice(10), 1);
  assert.equal(heard.get("/push/second-phone"), 1, "both of his phones");
  assert.deepEqual(await announceStartedDeals(now), { slots: 0, shoppers: 0 });
  console.log(JSON.stringify({ suite: "push-many", status: "passed", most }));
} finally {
  await prisma.marketCampaign.deleteMany({ where: { id: { in: campaigns } } });
  await prisma.pushSubscription.deleteMany({
    where: { endpoint: { startsWith: `https://${push.host}/` } },
  });
  await world?.unlist();
  await push.close();
  server.close();
  await prisma.$disconnect();
}
