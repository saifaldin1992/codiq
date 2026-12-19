/**
 * ق-322 (second slice) — «بدأ عرض الساعة» on the phones of a store's followers.
 *
 *   1. An hour running in a published campaign with an approved deal: the follower who ticked
 *      «والعروض أيضاً» hears it, linked to the campaign; the follower who did not, and the
 *      shopper who said yes to offers but follows no store in it, hear nothing.
 *   2. Announced once: the next tick, or a second worker, finds it claimed.
 *   3. An unpublished campaign's hour is never announced.
 *   4. An hour starting before the next tick gets a timer and is heard when it starts; a
 *      follower of two stores in it hears ONE notice naming the first «ومتاجر أخرى تتابعها».
 *   5. Without keys nothing runs.
 *   6. A follower whose three offers this week are spent hears nothing (offer-cap.ts).
 *
 * Run: pnpm push:deals:test
 */
import assert from "node:assert/strict";
import {
  browserKeys,
  decryptPush,
  startFakePushService,
  subscribeShopperPhone,
} from "./helpers/fake-push-service.mjs";
import { seedTestShopper } from "./helpers/market-shopper.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the fake push service's own certificate
const testId = `pdeal${Date.now().toString(36)}`;
const digits = String(Date.now() + 23).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { announceStartedDeals, armDealStarts } =
  await import("../src/modules/push-notifications/deal-start.ts");
const { generateVAPIDKeys } = await import("web-push");

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const push = await startFakePushService();
process.env.CODIQ_PUSH_TEST_HOST = push.host;

const keys = {
  fan: browserKeys(),
  quiet: browserKeys(),
  stranger: browserKeys(),
  capped: browserKeys(),
};
const seenBy = (name) =>
  push.received
    .filter((r) => r.path === `/push/${name}`)
    .map((r) => decryptPush(r.body, keys[name]));
const at = (msFromNow) => new Date(Date.now() + msFromNow);

let world;
const campaigns = [];
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, B } = world;
  const shopper = (n) => seedTestShopper(prisma, `077${digits}${n}`.slice(0, 11));
  const [fan, quiet, stranger] = [await shopper(1), await shopper(2), await shopper(3)];
  const capped = await shopper(4);
  const browser = (name, who, marketing) =>
    subscribeShopperPhone(prisma, push, keys, name, who, marketing);
  await browser("fan", fan, true);
  await browser("quiet", quiet, false);
  await browser("stranger", stranger, true);
  await browser("capped", capped, true);
  await prisma.shopperMarketingPush.createMany({
    data: [1, 2, 3].map((d) => ({
      shopperId: capped.id,
      source: "broadcast",
      sentAt: new Date(Date.now() - d * 86_400_000),
    })),
  });
  await prisma.shopperFollowedStore.createMany({
    data: [
      { shopperId: fan.id, storeId: A.store.id },
      { shopperId: quiet.id, storeId: A.store.id },
      { shopperId: capped.id, storeId: A.store.id },
    ],
  });
  const campaign = async (isPublished, label) => {
    const row = await prisma.marketCampaign.create({
      data: {
        slug: `${testId}-${label}`,
        title: `حملة ${label}`,
        startsAt: at(-86_400_000),
        endsAt: at(86_400_000),
        isPublished,
      },
    });
    campaigns.push(row.id);
    return row;
  };
  const slot = (campaignId, startsAt, deals) =>
    prisma.marketDealSlot.create({
      data: {
        campaignId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3_600_000),
        deals: {
          create: deals.map((m) => ({
            storeId: m.store.id,
            productId: m.product.id,
            percentOff: 20,
            status: "approved",
          })),
        },
      },
    });
  const live = await campaign(true, "live");
  const hidden = await campaign(false, "hidden");

  // ── 5. without keys nothing runs ──
  delete process.env.CODIQ_VAPID_PUBLIC_KEY;
  delete process.env.CODIQ_VAPID_PRIVATE_KEY;
  const running = await slot(live.id, at(-60_000), [A]);
  const unpublished = await slot(hidden.id, at(-60_000), [A]);
  assert.deepEqual(await announceStartedDeals(), { slots: 0, shoppers: 0 });
  assert.equal(await armDealStarts(), 0);
  const vapid = generateVAPIDKeys();
  process.env.CODIQ_VAPID_PUBLIC_KEY = vapid.publicKey;
  process.env.CODIQ_VAPID_PRIVATE_KEY = vapid.privateKey;

  // ── 1. the running hour ──
  const first = await announceStartedDeals();
  assert.ok(first.slots >= 1 && first.shoppers >= 1, JSON.stringify(first));
  assert.deepEqual(seenBy("fan"), [
    {
      title: "عرض الساعة",
      body: `بدأ عرض الساعة في ${A.store.name}.`,
      url: `/market/campaign/${live.slug}`,
      tag: `deal-slot-${running.id}`,
    },
  ]);
  assert.equal(seenBy("quiet").length, 0, "follows, but did not say yes to offers");
  assert.equal(seenBy("stranger").length, 0, "yes to offers, but follows no store in it");
  assert.equal(seenBy("capped").length, 0, "his three offers this week are spent");

  // ── 2. once ──
  await announceStartedDeals();
  assert.equal(seenBy("fan").length, 1, "claimed: a second tick tells nobody again");

  // ── 3. unpublished ──
  const untouched = await prisma.marketDealSlot.findUniqueOrThrow({
    where: { id: unpublished.id },
  });
  assert.equal(untouched.pushAnnouncedAt, null, "an unpublished campaign's hour is not told");

  // ── 4. a timer for the hour about to start, one notice for two stores ──
  await prisma.shopperFollowedStore.create({ data: { shopperId: fan.id, storeId: B.store.id } });
  const soon = await slot(live.id, at(1_500), [A, B]);
  assert.ok((await armDealStarts()) >= 1, "the coming hour is armed");
  assert.equal(await armDealStarts(), 0, "and not twice");
  for (let tries = 0; tries < 60 && seenBy("fan").length < 2; tries += 1)
    await new Promise((resolve) => setTimeout(resolve, 100));
  const [first2, second] = [A.store.name, B.store.name].sort();
  assert.deepEqual(seenBy("fan")[1], {
    title: "عرض الساعة",
    body: `بدأ عرض الساعة في ${first2} ومتاجر أخرى تتابعها.`,
    url: `/market/campaign/${live.slug}`,
    tag: `deal-slot-${soon.id}`,
  });
  assert.ok(second, "two stores were in it");
  assert.equal(seenBy("fan").length, 2, "one notice, not one per store");
  console.log("push-deals.integration OK");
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
