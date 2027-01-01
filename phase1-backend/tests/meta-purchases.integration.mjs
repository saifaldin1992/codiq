/**
 * ق-570 — «المشتريات إلى Meta من كودك»: Meta is told of an order by the server.
 *
 *   1. Closed until the platform's owner opens it, for one store or for all; the merchant's key goes
 *      in and never comes out, and it is sealed in the database.
 *   2. An order whose customer agreed is told once: the total, the products, the phone and the mail
 *      as SHA-256 alone, and the order's id, which the pixel in the browser says too. Pressed again
 *      it is not told again. The three ways to order from a store all tell.
 *   3. An order whose customer did not agree is not told, and nothing of him is kept for it.
 *   4. When the customer has the order Meta is told a second time, under another name, and what his
 *      browser said is emptied. An order that is cancelled empties it, and tells nothing more.
 *   5. What Meta does not take waits and is tried again; the merchant reads why, and a new key sends
 *      what waited. After the last try nothing is kept. The server and the worker tell it once.
 *   6. The store's pages say that it is told only while it is; a plan without the pixels, the
 *      merchant's switch and the platform's each stop it.
 *   7. An erased customer, and a removed key, leave nothing behind.
 *
 * Run: pnpm meta-purchases:test
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { guestPurchase } from "./helpers/guest-purchase.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_ENCRYPTION_KEY ??= "meta-purchases-test-root-not-a-secret-0123456789";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.test";
process.env.CODIQ_TRUSTED_EDGE = "cloudflare";
const testId = `mtp${Date.now().toString(36)}`;
const MINUTE = 60_000;

/** Meta: keeps what it is told, and answers what `answer` says. */
const heard = [];
const TAKEN = [200, { events_received: 1 }];
let answer = TAKEN;
const meta = createServer(async (incoming, outgoing) => {
  let body = "";
  for await (const part of incoming) body += part;
  heard.push({ path: incoming.url, ...JSON.parse(body) });
  outgoing.writeHead(answer[0], { "content-type": "application/json" });
  outgoing.end(JSON.stringify(answer[1]));
}).listen(0);
await new Promise((resolve) => meta.once("listening", resolve));
process.env.CODIQ_META_TEST_URL = `http://127.0.0.1:${meta.address().port}/v27.0`;

const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { storefrontBuyer } = await import("./helpers/storefront-buyer.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "meta-purchases-test-secret-only-not-for-production"
);
const { metaPurchasesSweepJob } = await import("../src/modules/meta-purchases/tell.ts");

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  for (let i = 0; i < 100; i += 1) {
    const found = await check();
    if (found) return found;
    await wait(50);
  }
  throw new Error(`timed out waiting for ${what}`);
}
const rowOf = (orderId) => prisma.metaPurchase.findUnique({ where: { orderId } });
/** Everything Meta was told of this order, in the order it heard it. */
const toldOf = (orderId) =>
  heard.flatMap((post) =>
    post.data.filter((event) => event.event_id.startsWith(orderId)).map((event) => event.event_name)
  );
/** The order's row once nobody is telling it: the claim of a try is ten minutes long. */
const settled = (orderId, what) =>
  until(async () => {
    const row = await rowOf(orderId);
    const inHand = row?.nextAttemptAt && row.nextAttemptAt.getTime() - Date.now() < 11 * MINUTE;
    return row && !inHand && row;
  }, what);

try {
  const owner = await platformOwnerToken(request, testId);
  const digits = String(Date.now()).slice(-8);
  const open = (tag, phone) =>
    merchantWithOneStore(request, prisma, { testId, tag, phone, password: "MetaOrders!2026" });
  const mine = await open("a", `+96477${digits}`);
  const other = await open("b", `+96478${digits}`);
  const on = (store, path, method = "GET", body) =>
    request(`/merchant/stores/${store.slug}${path}`, { method, token: store.token, body });
  const told = (store, body) => on(store, "/marketing/meta-purchases", body ? "PUT" : "GET", body);
  const pixels = (store, body) => on(store, "/marketing/integrations", "PUT", body);
  const override = (body) =>
    request("/platform/availability/overrides", {
      method: "POST",
      token: owner,
      body: { capabilityCode: "marketing.meta_purchases", reason: "تجربة", ...body },
    });

  const inStore = { storeId: mine.id };
  await prisma.deliveryRate.create({
    data: { ...inStore, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
  });
  const cup = await prisma.product.create({
    data: { ...inStore, sku: `${testId}-cup`, name: "كوب", priceIqd: 9000, stockQuantity: 500 },
    include: { variants: true },
  });

  let n = Number(digits.slice(-6));
  const AGREED = { "codiq-ad-consent": "yes" };
  const FBP = `fb.1.${Date.now()}.1098115397`;
  /** A guest's order; `said` is what his browser adds to it. */
  const buy = async (said = { headers: AGREED }, key = `${testId}-g${(n += 1)}`) => {
    await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
    const who = { base, ip: "203.0.113.7", slug: mine.slug, productId: cup.id, n, key };
    const placed = await guestPurchase({ ...who, ...said });
    assert.ok([200, 201].includes(placed.status), JSON.stringify(placed.payload));
    return placed.payload.order;
  };
  const move = async (order, ...statuses) => {
    for (const toStatus of statuses) {
      const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
      const moved = await on(mine, `/orders/${order.id}/status`, "POST", {
        ...{ toStatus, expectedVersion: version, returnReason: "changed_mind" },
      });
      assert.equal(moved.status, 200, JSON.stringify(moved.payload));
    }
  };
  const TO_THE_DOOR = ["processing", "preparation", "out_for_delivery", "completed"];

  // ── 1. closed until it is opened, and the key ──────────────────────────────
  const KEY = `EAAG${"k3y".repeat(20)}`;
  for (const body of [undefined, { metaKey: KEY }]) {
    const refused = await told(mine, body);
    assert.equal(refused.status, 423, JSON.stringify(refused.payload));
    assert.equal(refused.payload.error.state, "COMING_SOON");
  }
  await buy();
  assert.equal(await prisma.metaPurchase.count({ where: inStore }), 0, "closed, it keeps nothing");
  const forOne = await override({ scope: "store", storeSlug: mine.slug, state: "AVAILABLE" });
  assert.equal(forOne.status, 201, JSON.stringify(forOne.payload));
  assert.equal(
    (await told(other, { metaKey: KEY })).status,
    423,
    "opened for one, not for another"
  );

  assert.deepEqual((await told(mine)).payload, {
    ...{ hasKey: false, testCode: null, toldAt: null, refusal: null },
  });
  for (const [body, code] of [
    [{ metaKey: "قصير" }, "INVALID_META_KEY"],
    [{ metaKey: `${KEY} ${KEY}` }, "INVALID_META_KEY"],
    [{ testCode: "TEST 1" }, "INVALID_META_TEST_CODE"],
  ])
    assert.equal((await told(mine, body)).payload.error.code, code);
  const saved = await told(mine, { metaKey: ` ${KEY} `, testCode: "TEST81234" });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.ok(!JSON.stringify(saved.payload).includes("k3y"), "the key never comes out");
  assert.equal(saved.payload.hasKey, true);
  const kept = await prisma.storeMarketingSettings.findUniqueOrThrow({ where: inStore });
  assert.match(kept.metaKeySealed, /^codiq1\./, "and it is sealed");

  const facesOf = async (slug) => (await request(`/store/${slug}/public-config`)).payload.pixels;
  assert.equal(await facesOf(mine.slug), undefined, "a key without the pixel tells nothing");
  const PIXEL = "123456789012345";
  assert.equal((await pixels(mine, { metaPixelId: PIXEL, isEnabled: true })).status, 200);
  assert.deepEqual(await facesOf(mine.slug), { metaPixelId: PIXEL, ordersToMeta: true });

  // ── 2. an order whose customer agreed ──────────────────────────────────────
  const agreed = {
    headers: { ...AGREED, "user-agent": "Mozilla/5.0 (Test)" },
    cookies: { _fbp: FBP, _fbc: "<script>" },
  };
  const key = `${testId}-first`;
  const first = await buy(agreed, key);
  await settled(first.id, "the first order's word");
  assert.deepEqual(toldOf(first.id), ["Purchase"]);
  const post = heard.at(-1);
  assert.equal(post.path, `/v27.0/${PIXEL}/events`);
  assert.deepEqual([post.access_token, post.test_event_code], [KEY, "TEST81234"]);
  const row = await prisma.storeOrder.findUniqueOrThrow({ where: { id: first.id } });
  const phone = row.recipientPhone.replace(/\D/g, "");
  assert.match(phone, /^9647\d{9}$/);
  assert.deepEqual(post.data, [
    {
      event_name: "Purchase",
      event_id: first.id,
      event_time: Math.floor(row.createdAt.getTime() / 1000),
      action_source: "website",
      event_source_url: `https://codiq.test/store/${mine.slug}/checkout`,
      user_data: {
        ph: [sha256(phone)],
        country: [sha256("iq")],
        client_ip_address: "203.0.113.7",
        client_user_agent: "Mozilla/5.0 (Test)",
        fbp: FBP,
      },
      custom_data: {
        ...{ currency: "IQD", value: 12000, order_id: first.orderNumber },
        ...{ content_type: "product", content_ids: [cup.id] },
      },
    },
  ]);
  assert.ok(!JSON.stringify(post).includes(phone), "his number goes only as its SHA-256");
  const again = await buy(agreed, key);
  assert.equal(again.id, first.id, "the same press is the same order");
  await wait(300);
  assert.deepEqual(toldOf(first.id), ["Purchase"], "and Meta hears of it once");
  assert.ok((await told(mine)).payload.toldAt, "the merchant reads when Meta last heard");

  // Signed in, with a mail; and from the form on a product's page.
  const buyer = storefrontBuyer({
    ...{ request, prisma, base, slug: mine.slug, testId, password: "MetaBuyer!2026" },
  });
  const she = await buyer.shopper(1);
  await buyer.add(she, cup.id, cup.variants[0].id, 1);
  const hers = await buyer.pay(she, {}, AGREED);
  assert.equal(hers.status, 201, JSON.stringify(hers.payload));
  await settled(hers.payload.order.id, "a signed-in shopper's order");
  assert.deepEqual(toldOf(hers.payload.order.id), ["Purchase"]);
  assert.deepEqual(heard.at(-1).data[0].user_data.em, [sha256(`${testId}.s1@codiq.test`)]);
  const fromAd = await cookieBrowser(base).request(`/store/${mine.slug}/checkout/landing`, {
    method: "POST",
    headers: { "idempotency-key": `${testId}-from-an-ad`, ...AGREED },
    body: {
      ...{ variantId: cup.variants[0].id, quantity: 2, fullName: "ضيف", phone: "07901112233" },
      ...{ governorate: "Baghdad", city: "بغداد", landmark: "قرب الجسر" },
    },
  });
  assert.equal(fromAd.status, 201, JSON.stringify(fromAd.payload));
  await settled(fromAd.payload.order.id, "an order from an ad's page");
  assert.deepEqual(toldOf(fromAd.payload.order.id), ["Purchase"]);

  // ── 3. an order whose customer did not agree ───────────────────────────────
  for (const headers of [undefined, { "codiq-ad-consent": "no" }]) {
    const silent = await buy({ headers, cookies: { _fbp: FBP } });
    await wait(200);
    assert.equal(await rowOf(silent.id), null, "nothing of him is kept");
    await move(silent, ...TO_THE_DOOR);
    await metaPurchasesSweepJob();
    assert.deepEqual(toldOf(silent.id), [], "and nothing is told, then or when he has it");
  }

  // ── 4. received, or cancelled ──────────────────────────────────────────────
  assert.ok((await rowOf(first.id)).browser, "kept while its delivery is to be told");
  await move(first, ...TO_THE_DOOR);
  const done = await until(async () => {
    const now = await rowOf(first.id);
    return now.receiptToldAt && now;
  }, "the delivery");
  assert.deepEqual(toldOf(first.id), ["Purchase", "OrderDelivered"]);
  const [delivery] = heard.at(-1).data;
  assert.deepEqual(delivery.original_event_data, {
    ...{ event_name: "Purchase", event_id: first.id, order_id: first.orderNumber },
    event_time: Math.floor(row.createdAt.getTime() / 1000),
  });
  assert.equal(delivery.event_time, Math.floor(done.receivedAt.getTime() / 1000));
  assert.deepEqual([done.browser, done.nextAttemptAt], [null, null], "and nothing of him is left");
  await metaPurchasesSweepJob(new Date(Date.now() + 60 * MINUTE));
  await move(first, "returned");
  assert.deepEqual(toldOf(first.id), ["Purchase", "OrderDelivered"]);

  const dropped = await buy();
  await settled(dropped.id, "an order that will be cancelled");
  await move(dropped, "cancelled");
  await until(async () => (await rowOf(dropped.id)).browser === null, "its browser emptied");
  assert.deepEqual(toldOf(dropped.id), ["Purchase"]);

  // A move the server never heard of (it was restarted): the worker finds it.
  const missed = await buy();
  await settled(missed.id, "an order received unheard");
  await prisma.storeOrder.update({
    where: { id: missed.id },
    data: { status: "completed", statusUpdatedAt: new Date() },
  });
  await metaPurchasesSweepJob();
  assert.deepEqual(toldOf(missed.id), ["Purchase", "OrderDelivered"]);

  // ── 5. what Meta does not take ─────────────────────────────────────────────
  const refusal = (code, error_subcode) => [400, { error: { message: "no", code, error_subcode } }];
  for (const [said, why] of [
    [refusal(190), "key"],
    [refusal(100, 33), "pixel"],
    [refusal(200), "pixel"],
    [refusal(100), "other"],
  ]) {
    answer = said;
    await settled((await buy()).id, why);
    assert.equal((await told(mine)).payload.refusal, why);
  }
  answer = [503, {}];
  const waiting = await buy();
  const later = await settled(waiting.id, "a try that failed");
  assert.equal(later.attempts, 1);
  assert.ok(later.nextAttemptAt.getTime() - Date.now() > 29 * MINUTE, "half an hour from now");
  assert.equal((await told(mine)).payload.refusal, "other", "no answer is not a refusal");
  await metaPurchasesSweepJob();
  assert.equal((await rowOf(waiting.id)).attempts, 1, "not before its time");

  answer = TAKEN;
  const fixed = await told(mine, { metaKey: `${KEY}new` });
  assert.deepEqual([fixed.payload.refusal, fixed.payload.testCode], [null, "TEST81234"]);
  await Promise.all([metaPurchasesSweepJob(), metaPurchasesSweepJob()]);
  assert.equal((await rowOf(waiting.id)).nextAttemptAt, null, "the new key sends what waited");
  const tries = heard.filter((one) => one.data.some((event) => event.event_id === waiting.id));
  assert.equal(tries.length, 2, "one that failed and one that was taken, whoever sent it");
  assert.equal(tries[1].access_token, `${KEY}new`);

  answer = [503, {}];
  const lost = await buy();
  let clock = (await settled(lost.id, "the first of eight tries")).nextAttemptAt;
  for (let tried = 2; tried <= 8; tried += 1) {
    await metaPurchasesSweepJob(new Date(clock.getTime() + 1000));
    const now = await rowOf(lost.id);
    assert.equal(now.attempts, tried);
    clock = now.nextAttemptAt;
  }
  assert.deepEqual([clock, (await rowOf(lost.id)).browser], [null, null], "then it is let go");
  answer = TAKEN;

  // ── 6. what stops it ───────────────────────────────────────────────────────
  assert.equal((await pixels(mine, { isEnabled: false })).status, 200);
  assert.equal(await facesOf(mine.slug), undefined);
  assert.equal(await rowOf((await buy()).id), null, "the merchant's switch is off");
  assert.equal((await pixels(mine, { isEnabled: true })).status, 200);
  const shut = await override({ scope: "store", storeSlug: mine.slug, state: "DISABLED" });
  assert.equal(shut.status, 201, JSON.stringify(shut.payload));
  assert.deepEqual(await facesOf(mine.slug), { metaPixelId: PIXEL }, "the pixel alone goes on");
  assert.equal(await rowOf((await buy()).id), null, "the platform closed it");
  await override({ scope: "store", storeSlug: mine.slug, state: "AVAILABLE" });
  assert.equal((await facesOf(mine.slug)).ordersToMeta, true);

  // The store rests: what was ordered before is still delivered, and told.
  const onTheWay = await buy();
  await settled(onTheWay.id, "an order before the holiday");
  await prisma.store.update({ where: { id: mine.id }, data: { status: "paused" } });
  await move(onTheWay, ...TO_THE_DOOR);
  await until(async () => (await rowOf(onTheWay.id)).receiptToldAt, "its delivery, in the holiday");
  await prisma.store.update({ where: { id: mine.id }, data: { status: "active" } });

  // ── 7. erased, and taken back ──────────────────────────────────────────────
  answer = [503, {}];
  const his = await buy();
  await settled(his.id, "an order before he is erased");
  await move(his, ...TO_THE_DOOR);
  assert.ok((await rowOf(his.id)).browser, "its words still wait");
  const { customerId } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: his.id } });
  const erased = await on(mine, `/customers/${customerId}/erase`, "POST", {});
  assert.ok(erased.status < 300, JSON.stringify(erased.payload));
  assert.equal(await rowOf(his.id), null, "an erased customer leaves nothing here");

  await settled((await buy()).id, "an order before the key is removed");
  const removed = await told(mine, { metaKey: null });
  assert.deepEqual([removed.payload.hasKey, removed.payload.testCode], [false, "TEST81234"]);
  assert.equal(await prisma.metaPurchase.count({ where: inStore }), 0, "nothing waits for no key");
  assert.deepEqual(await facesOf(mine.slug), { metaPixelId: PIXEL });

  // A plan that does not open the pixels takes no key.
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: mine.id } });
  const { noDaysLeft } = await import("./helpers/plan-change.js");
  const limits = { max_stores: 5, social_pixels: 0 };
  const plan = await prisma.plan.create({
    data: {
      ...{ code: testId, name: "بلا بكسل", isListed: false },
      versions: { create: { version: 1, monthlyPriceIqd: 0, commissionBps: 0, limits } },
    },
    include: { versions: true },
  });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: plan.id, planVersionId: plan.versions[0].id },
  });
  await noDaysLeft(prisma, merchantId);
  const locked = await told(mine, { metaKey: KEY });
  assert.equal(locked.payload.error.code, "PLAN_FEATURE_LOCKED", JSON.stringify(locked.payload));

  console.log(JSON.stringify({ suite: "meta-purchases", status: "passed", heard: heard.length }));
} finally {
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => meta.close(resolve));
  await prisma.$disconnect();
}
