/**
 * ق-331 (24-د) — a store's webhooks.
 *
 *   1. Only https names are saved: http, a number, credentials, an internal name are refused; the
 *      secret comes back once and is sealed in the database, never in the clear.
 *   2. A market order reaches the address signed (t=…,v1=HMAC of "t.body"), thin: ids, number,
 *      total — no buyer's name or phone.
 *   3. A status change reaches only the address that asked for it.
 *   4. A failing message is retried on the schedule with the same event id, eight times. Then it is
 *      lost and the address goes on (ق-568); three lost with nothing arriving between them stop it:
 *      nothing more is queued until the owner turns it back on, and he is told by mail and on his
 *      dashboard. One arriving begins the count again, and so does turning it on.
 *   5. «أرسل تجربة» answers with what the address said.
 *   6. Five at most; staff cannot touch them; another store cannot delete them.
 *   7. A name that resolves inside is refused at the moment of connecting; the log keeps 30 days.
 *
 * Run: pnpm webhooks:test
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { putOnPlan } from "./helpers/plan-change.js";
import { startSelfSignedServer } from "./helpers/self-signed-https.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const testId = `whk${Date.now().toString(36)}`;
const digits = String(Date.now() + 37).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);

const received = [];
const failing = new Set();
const receiver = await startSelfSignedServer((request, body) => {
  received.push({ path: request.url, headers: request.headers, body: body.toString("utf8") });
  return failing.has(request.url) ? 500 : 204;
});
process.env.CODIQ_WEBHOOK_TEST_HOST = receiver.host;

const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { webhookSweepJob, MAX_ATTEMPTS } = await import("../src/modules/store-webhooks/dispatch.ts");
const { postSigned } = await import("../src/modules/store-webhooks/send.ts");
const { isInternalAddress } = await import("../src/modules/store-webhooks/address.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
await prisma.storefrontRateLimit.deleteMany({});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const code = (answer) => answer.payload?.error?.code;

async function until(check, what) {
  for (let i = 0; i < 100; i += 1) {
    const found = check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timed out waiting for ${what}`);
}
const arrived = (path, type) =>
  until(
    () => received.find((r) => r.path === path && JSON.parse(r.body).type === type),
    `${type} at ${path}`
  );

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, A2, staffA, shopper } = world;
  await putOnPlan(prisma, A.store.id, "pro"); // the first plan that sells this
  const hooks = `/merchant/stores/${A.store.slug}/webhooks`;
  const add = (path, events) =>
    A.api.request(hooks, {
      method: "POST",
      body: { url: `https://${receiver.host}${path}`, events },
    });

  // ── 1. what may be saved ──
  for (const url of [
    "http://example.com/hook",
    "https://203.0.113.9/hook",
    "https://user:pw@example.com/hook",
    "https://printer.local/hook",
    "https://localhost/hook",
  ]) {
    const refused = await A.api.request(hooks, {
      method: "POST",
      body: { url, events: ["order.created"] },
    });
    assert.equal(refused.status, 422, `${url} → ${JSON.stringify(refused.payload)}`);
    assert.equal(code(refused), "WEBHOOK_URL_REFUSED");
  }
  const orders = await add("/orders", ["order.created"]);
  assert.equal(orders.status, 201, JSON.stringify(orders.payload));
  const { secret, webhook } = orders.payload;
  assert.match(secret, /^whsec_[A-Za-z0-9_-]{43}$/);
  const row = await prisma.storeWebhook.findUniqueOrThrow({ where: { id: webhook.id } });
  assert.ok(!row.secretSealed.includes(secret.slice(6)), "the secret is sealed, not kept clear");
  const listed = await A.api.request(hooks);
  assert.equal(listed.status, 200);
  assert.ok(!JSON.stringify(listed.payload).includes(secret), "the list never shows the secret");
  assert.ok(!JSON.stringify(listed.payload).includes("secretSealed"));
  const moves = await add("/moves", ["order.status_changed"]);
  assert.equal(moves.status, 201);

  // ── 2. an order, signed and thin ──
  const order = await world.buy(shopper, A);
  const got = await arrived("/orders", "order.created");
  const { t, v1 } = Object.fromEntries(
    got.headers["codiq-signature"].split(",").map((part) => part.split("="))
  );
  assert.equal(v1, createHmac("sha256", secret).update(`${t}.${got.body}`).digest("hex"));
  assert.ok(Math.abs(Date.now() / 1000 - Number(t)) < 60, "signed now");
  const body = JSON.parse(got.body);
  assert.equal(got.headers["codiq-event"], "order.created");
  assert.equal(got.headers["codiq-event-id"], body.id);
  assert.equal(body.store, A.store.slug);
  assert.equal(body.data.orderId, order.id);
  assert.equal(body.data.totalIqd, order.totalIqd ?? body.data.totalIqd);
  for (const personal of [shopper.name, shopper.phone].filter(Boolean))
    assert.ok(!got.body.includes(personal), "no buyer's name or phone in the payload");
  assert.ok(!received.some((r) => r.path === "/moves"), "the status hook did not hear the order");

  // ── 3. a move, to the address that asked ──
  const moved = await A.api.request(`/merchant/stores/${A.store.slug}/orders/${order.id}/status`, {
    method: "POST",
    body: { toStatus: "processing", expectedVersion: 1 },
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  const change = JSON.parse((await arrived("/moves", "order.status_changed")).body);
  assert.equal(change.data.to, "processing");
  assert.equal(received.filter((r) => r.path === "/orders").length, 1, "orders hook heard once");

  // ── 4. retried, then lost; three lost, then stopped ──
  const isOrders = ({ id }) => id === webhook.id;
  failing.add("/orders");
  const second = await world.buy(shopper, A);
  let delivery;
  for (let i = 0; i < 100; i += 1) {
    delivery = await prisma.storeWebhookDelivery.findFirst({
      where: { webhookId: webhook.id, payload: { path: ["data", "orderId"], equals: second.id } },
    });
    if (delivery?.lastStatus) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(delivery.status, "pending");
  assert.equal(delivery.lastStatus, 500);
  const waited = delivery.nextAttemptAt.getTime() - delivery.createdAt.getTime();
  assert.ok(waited > 29 * 60_000 && waited < 31 * 60_000, `first wait is 30 minutes (${waited})`);
  let clock = delivery.nextAttemptAt.getTime();
  for (let attempt = 2; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const early = await webhookSweepJob(new Date(clock - 60_000));
    assert.equal(early.delivered, 0);
    const before = received.length;
    // Two workers on the same tick: the claim lets only one of them send it.
    const tick = new Date(clock + 1000);
    await Promise.all([webhookSweepJob(tick), webhookSweepJob(tick)]);
    assert.equal(received.length, before + 1, `attempt ${attempt} was sent once`);
    delivery = await prisma.storeWebhookDelivery.findUniqueOrThrow({ where: { id: delivery.id } });
    assert.equal(delivery.attempts, attempt);
    clock = delivery.nextAttemptAt.getTime();
  }
  const tries = received.filter((r) => r.path === "/orders").slice(1);
  assert.equal(tries.length, MAX_ATTEMPTS);
  assert.equal(new Set(tries.map((r) => r.headers["codiq-event-id"])).size, 1, "one event id");
  assert.deepEqual(
    tries.map((r) => r.headers["codiq-delivery-attempt"]),
    Array.from({ length: MAX_ATTEMPTS }, (_, i) => String(i + 1))
  );
  assert.equal(delivery.status, "failed");
  const hook = () => prisma.storeWebhook.findUniqueOrThrow({ where: { id: webhook.id } });
  const stoppedMails = () =>
    prisma.notificationOutbox.findMany({
      where: { storeId: A.store.id, eventType: "store.webhook_stopped" },
    });
  const waiting = async () =>
    (await A.api.request(`/merchant/stores/${A.store.slug}/attention`)).payload.counts.webhooks;
  /** A new order whose message has one attempt left, and the tick that spends it. */
  const loseOne = async () => {
    const { id } = await world.buy(shopper, A);
    const about = { webhookId: webhook.id, payload: { path: ["data", "orderId"], equals: id } };
    for (let i = 0; i < 100; i += 1) {
      const row = await prisma.storeWebhookDelivery.findFirst({ where: about });
      if (row?.lastStatus) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await prisma.storeWebhookDelivery.updateMany({
      where: about,
      data: { attempts: MAX_ATTEMPTS - 1, nextAttemptAt: new Date() },
    });
    const tick = new Date(Date.now() + 1000);
    await Promise.all([webhookSweepJob(tick), webhookSweepJob(tick)]);
  };
  const lost = async () => [(await hook()).lostInARow, (await hook()).disabledAt !== null];
  assert.deepEqual(await lost(), [1, false], "one message lost stops nothing");
  failing.delete("/orders");
  await world.buy(shopper, A);
  await until(() => received.at(-1).path === "/orders" && !failing.size, "the next message");
  for (let i = 0; i < 100 && (await hook()).lostInARow; i += 1)
    await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(await lost(), [0, false], "one that arrives begins the count again");
  failing.add("/orders");
  await loseOne();
  await loseOne();
  assert.deepEqual(await lost(), [2, false]);
  assert.equal((await A.api.request(hooks)).payload.webhooks.find(isOrders).lostInARow, 2);
  assert.deepEqual([(await stoppedMails()).length, await waiting()], [0, undefined]);
  await loseOne();
  assert.deepEqual(await lost(), [3, true], "three in a row stop the address");
  const mails = await stoppedMails();
  assert.equal(mails.length, 1, "his mail, once");
  assert.deepEqual([mails[0].recipient, mails[0].recipientKind], [A.email, "merchant"]);
  assert.ok(!JSON.stringify(mails[0].payload).includes("/orders"), "the host alone, no path");
  const letter = await renderMessage(mails[0]);
  for (const said of [A.store.name, receiver.host, "500", "شغّله من جديد"])
    assert.ok(`${letter.subject} ${letter.body}`.includes(said), said);
  assert.equal(await waiting(), 1, "…and «يحتاج متابعة» on his dashboard");
  const count = await prisma.storeWebhookDelivery.count({ where: { webhookId: webhook.id } });
  await world.buy(shopper, A);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(
    await prisma.storeWebhookDelivery.count({ where: { webhookId: webhook.id } }),
    count,
    "nothing is queued for a stopped address"
  );
  failing.delete("/orders");
  const on = await A.api.request(`${hooks}/${webhook.id}/enable`, { method: "POST" });
  assert.equal(on.status, 200);
  assert.equal(on.payload.webhook.disabledAt, null);
  assert.deepEqual(
    [await lost(), await waiting()],
    [[0, false], undefined],
    "counted from nothing"
  );
  const heard = received.filter((r) => r.path === "/orders").length;
  await world.buy(shopper, A);
  await until(
    () => received.filter((r) => r.path === "/orders").length === heard + 1,
    "delivery after turning it back on"
  );

  // ── 5. a ping ──
  const ping = await A.api.request(`${hooks}/${moves.payload.webhook.id}/ping`, { method: "POST" });
  assert.equal(ping.status, 200, JSON.stringify(ping.payload));
  assert.deepEqual(ping.payload.result, { ok: true, status: 204, error: null });
  failing.add("/moves");
  const bad = await A.api.request(`${hooks}/${moves.payload.webhook.id}/ping`, { method: "POST" });
  assert.equal(bad.payload.result.ok, false);
  assert.equal(bad.payload.result.status, 500);

  // ── 6. limits and walls ──
  for (let i = 0; i < 3; i += 1) assert.equal((await add(`/x${i}`, ["order.created"])).status, 201);
  const sixth = await add("/x9", ["order.created"]);
  assert.equal(sixth.status, 409);
  assert.equal(code(sixth), "WEBHOOK_LIMIT");
  const asStaff = await staffA.request(hooks);
  assert.equal(asStaff.status, 403, JSON.stringify(asStaff.payload));
  const other = await A2.api.request(`/merchant/stores/${A2.store.slug}/webhooks/${webhook.id}`, {
    method: "DELETE",
  });
  assert.equal(other.status, 404);
  assert.equal(code(other), "WEBHOOK_NOT_FOUND");
  const gone = await A.api.request(`${hooks}/${webhook.id}`, { method: "DELETE" });
  assert.equal(gone.status, 200);

  // ── 7. inside addresses at connect time; the log is trimmed ──
  for (const address of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "::1", "::ffff:192.168.1.1"])
    assert.ok(isInternalAddress(address), address);
  for (const address of ["8.8.8.8", "2606:4700:4700::1111"]) assert.ok(!isInternalAddress(address));
  const port = receiver.host.split(":")[1];
  const inside = await postSigned(`https://localhost:${port}/x`, "s", {}, "{}");
  assert.deepEqual(inside, { ok: false, status: null, error: "عنوان داخليّ مرفوض" });
  const old = await prisma.storeWebhookDelivery.findFirstOrThrow({
    where: { webhookId: moves.payload.webhook.id },
  });
  await prisma.storeWebhookDelivery.update({
    where: { id: old.id },
    data: { createdAt: new Date(Date.now() - 31 * 24 * 3600_000) },
  });
  const swept = await webhookSweepJob();
  assert.ok(swept.trimmed >= 1, "deliveries older than 30 days are removed");

  console.log("webhooks.integration OK");
} finally {
  await prisma.storeWebhook
    .deleteMany({ where: { store: { slug: { startsWith: testId } } } })
    .catch(() => undefined);
  await world?.unlist();
  server.close();
  await receiver.close();
  await prisma.$disconnect();
}
