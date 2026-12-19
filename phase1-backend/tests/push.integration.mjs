/**
 * ق-322 — push notifications to the shopper's phone.
 *
 *   1. OFF WITHOUT KEYS: the key endpoint says so and a browser's yes is refused by name.
 *   2. Only a browser push service may be the address: another host, or http, is refused — the
 *      server would otherwise POST wherever a caller pointed it.
 *   3. A market shopper says yes; the merchant moves his order on → his phone gets «طلبك …: تم
 *      القبول», signed (VAPID) and encrypted to the browser's own keys; the test decrypts it.
 *      His own cancel is not pushed back to him.
 *   4. The store answers him in a conversation → «ردّ المتجر على رسالتك.», linking to the thread,
 *      and the message text itself is not in the push.
 *   5. A store's own customer says yes on that store's app and hears about his order there.
 *   6. A browser the push service reports gone (410) is deleted; «no» deletes the row too.
 *
 * Run: pnpm push:test
 */
import assert from "node:assert/strict";
import { browserKeys, decryptPush, startFakePushService } from "./helpers/fake-push-service.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the fake push service's own certificate
const testId = `push${Date.now().toString(36)}`;
const digits = String(Date.now() + 11).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { domainEvents } = await import("../src/events/domain-events.ts");
const { generateVAPIDKeys } = await import("web-push");
await prisma.storefrontRateLimit.deleteMany({});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const push = await startFakePushService();
process.env.CODIQ_PUSH_TEST_HOST = push.host;
const vapid = generateVAPIDKeys();
const keysOn = () => {
  process.env.CODIQ_VAPID_PUBLIC_KEY = vapid.publicKey;
  process.env.CODIQ_VAPID_PRIVATE_KEY = vapid.privateKey;
  process.env.CODIQ_VAPID_SUBJECT = "mailto:push-test@codiq.test";
};
const subscription = (name, keys, marketing = false) => ({
  endpoint: push.endpoint(name),
  keys: { p256dh: keys.p256dh, auth: keys.authKey },
  marketing,
});
/** The pushes that reached one browser, decrypted as the phone would. */
const seenBy = (name, keys) =>
  push.received.filter((r) => r.path === `/push/${name}`).map((r) => decryptPush(r.body, keys));

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { client, A, shopper } = world;
  const phone = browserKeys();
  const mine = "/market/push/subscription";

  // ── 1. off without keys ──
  delete process.env.CODIQ_VAPID_PUBLIC_KEY;
  delete process.env.CODIQ_VAPID_PRIVATE_KEY;
  const off = await client().request("/public/push/key");
  assert.deepEqual(off.payload, { enabled: false, publicKey: null });
  const refused = await shopper.api.request(mine, {
    method: "PUT",
    body: subscription("shopper", phone),
  });
  assert.deepEqual([refused.status, refused.payload.error.code], [409, "PUSH_NOT_CONFIGURED"]);
  keysOn();
  const on = await client().request("/public/push/key");
  assert.deepEqual(on.payload, { enabled: true, publicKey: vapid.publicKey });

  // ── 2. only a push service ──
  for (const endpoint of ["https://attacker.example/collect", `http://${push.host}/push/x`]) {
    const bad = await shopper.api.request(mine, {
      method: "PUT",
      body: { ...subscription("x", phone), endpoint },
    });
    assert.deepEqual(
      [bad.status, bad.payload.error.code],
      [422, "PUSH_ENDPOINT_REFUSED"],
      endpoint
    );
  }
  const anonymous = await client().request(mine, {
    method: "PUT",
    body: subscription("shopper", phone),
  });
  assert.equal(anonymous.status, 401);

  // ── 3. the shopper's order moves on ──
  const yes = await shopper.api.request(mine, {
    method: "PUT",
    body: subscription("shopper", phone),
  });
  assert.deepEqual(yes.payload, { subscribed: true, marketing: false });
  const state = await shopper.api.request(
    `${mine}?endpoint=${encodeURIComponent(push.endpoint("shopper"))}`
  );
  assert.deepEqual(state.payload, { subscribed: true, marketing: false });
  const order = await world.buy(shopper, A);
  await domainEvents.drain();
  assert.equal(seenBy("shopper", phone).length, 0, "his own new order is not news to him");
  const moved = await A.api.request(`/merchant/stores/${A.store.slug}/orders/${order.id}/status`, {
    method: "POST",
    body: { toStatus: "processing", expectedVersion: 1 },
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  await domainEvents.drain();
  const [accepted] = seenBy("shopper", phone);
  assert.deepEqual(accepted, {
    title: A.store.name,
    body: `طلبك ${order.orderNumber}: تم القبول`,
    url: `/market/orders/${order.id}`,
    tag: `order-${order.id}`,
  });
  const sent = push.received.at(-1).headers;
  assert.equal(sent["content-encoding"], "aes128gcm");
  assert.match(sent.authorization, /^vapid t=.+, k=/, "signed with the platform's key");
  assert.ok(Number(sent.ttl) > 0);

  // ── 4. the store answers him ──
  const opened = await shopper.api.request("/market/messages", {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  const conversationId = opened.payload.conversation.id;
  await shopper.api.request(`/market/messages/${conversationId}`, {
    method: "POST",
    body: { action: "human" },
  });
  const secret = `${testId} كود الخصم السرّي`;
  const replied = await A.api.request(
    `/merchant/stores/${A.store.slug}/messages/${conversationId}`,
    { method: "POST", body: { body: secret } }
  );
  assert.equal(replied.status, 201, JSON.stringify(replied.payload));
  await domainEvents.drain();
  const reply = seenBy("shopper", phone).at(-1);
  assert.deepEqual(reply, {
    title: A.store.name,
    body: "ردّ المتجر على رسالتك.",
    url: `/market/messages/${conversationId}`,
    tag: `conversation-${conversationId}`,
  });
  assert.ok(!JSON.stringify(reply).includes(secret), "the lock screen never shows the message");

  // ── 5. a store's own customer, on that store's app ──
  const request = (path, { method = "GET", body, token } = {}) =>
    client(token).request(path, { method, body });
  const buyer = storefrontBuyer({
    request,
    prisma,
    base,
    slug: A.store.slug,
    testId,
    password: "PushCustomer!2026",
  });
  const customer = await buyer.shopper(1);
  const customerPhone = browserKeys();
  const own = `/store/${A.store.slug}/push/subscription`;
  const customerYes = await request(own, {
    method: "PUT",
    token: customer.token,
    body: subscription("customer", customerPhone, true),
  });
  assert.deepEqual(customerYes.payload, { subscribed: true, marketing: true });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: A.product.id },
  });
  const storeOrder = async () => {
    await buyer.add(customer, A.product.id, variant.id, 1);
    const placed = await buyer.pay(customer);
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order;
  };
  const accept = async (id) => {
    const answer = await A.api.request(`/merchant/stores/${A.store.slug}/orders/${id}/status`, {
      method: "POST",
      body: { toStatus: "processing", expectedVersion: 1 },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    await domainEvents.drain();
  };
  // his own cancel is not pushed back to him
  const changedMind = await storeOrder();
  const cancelled = await request(
    `/store/${A.store.slug}/account/orders/${changedMind.id}/cancel`,
    {
      method: "POST",
      token: customer.token,
      body: { reason: "غيّرت رأيي" },
    }
  );
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.payload));
  await domainEvents.drain();
  assert.equal(seenBy("customer", customerPhone).length, 0, "his own cancel is not pushed");
  const kept = await storeOrder();
  await accept(kept.id);
  assert.deepEqual(seenBy("customer", customerPhone), [
    {
      title: A.store.name,
      body: `طلبك ${kept.orderNumber}: تم القبول`,
      url: `/store/${A.store.slug}/account/orders/${kept.id}`,
      tag: `order-${kept.id}`,
    },
  ]);
  assert.equal(seenBy("shopper", phone).length, 2, "the market shopper hears nothing of it");

  // ── 6. gone and no ──
  push.markGone("customer");
  await accept((await storeOrder()).id);
  assert.equal(
    await prisma.pushSubscription.count({ where: { endpoint: push.endpoint("customer") } }),
    0,
    "410 from the push service deletes the browser"
  );
  const no = await shopper.api.request(mine, {
    method: "DELETE",
    body: { endpoint: push.endpoint("shopper") },
  });
  assert.deepEqual(no.payload, { subscribed: false, marketing: false });
  assert.equal(
    await prisma.pushSubscription.count({ where: { endpoint: push.endpoint("shopper") } }),
    0
  );
  console.log("push.integration OK");
} finally {
  await prisma.pushSubscription.deleteMany({
    where: { endpoint: { startsWith: `https://${push.host}/` } },
  });
  await world?.unlist();
  await push.close();
  server.close();
  await prisma.$disconnect();
}
