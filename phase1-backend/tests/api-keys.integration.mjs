/**
 * ق-323 (ت-9) — a store's API keys.
 *
 *   1. The owner makes a key: the secret comes back ONCE, the list never shows it, and the
 *      database holds only its SHA-256.
 *   2. The key reads the catalogue and moves an order on — recorded as the merchant's.
 *   3. It is refused what is not catalogue, stock, orders or reading customers: settings, the
 *      team room, the keys themselves; and the home screen leaves out the merchant's wallet.
 *   4. It opens no other store, not even the same merchant's second one.
 *   5. A malformed or unknown key is 401; staff cannot make keys; revoked is 401 by name.
 *   6. Ten live keys at most; a spent minute budget is 429.
 *
 * Run: pnpm api-keys:test
 */
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { putOnPlan } from "./helpers/plan-change.js";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `apik${Date.now().toString(36)}`;
const digits = String(Date.now() + 31).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
await prisma.storefrontRateLimit.deleteMany({});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

/** A server-to-server call: no Origin, no cookie — a bearer key and JSON. */
async function withKey(key, path, { method = "GET", body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, payload: text ? JSON.parse(text) : null };
}
const code = (answer) => answer.payload?.error?.code;

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, A2, staffA, shopper } = world;
  await putOnPlan(prisma, A.store.id, "pro"); // the first plan that sells this
  const keys = `/merchant/stores/${A.store.slug}/api-keys`;

  // ── 1. made once, kept as a hash ──
  const made = await A.api.request(keys, { method: "POST", body: { name: "المخزن" } });
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const { secret, key } = made.payload;
  assert.match(secret, /^cdq_[A-Za-z0-9_-]{43}$/);
  assert.equal(key.prefix, secret.slice(0, 12));
  const listed = await A.api.request(keys);
  assert.equal(listed.status, 200);
  assert.ok(!JSON.stringify(listed.payload).includes(secret), "the list never shows the secret");
  assert.equal(listed.payload.keys[0].name, "المخزن");
  const row = await prisma.storeApiKey.findUniqueOrThrow({ where: { id: key.id } });
  assert.equal(row.secretHash, createHash("sha256").update(secret).digest("hex"));
  assert.ok(!JSON.stringify(row).includes(secret.slice(12)), "the secret is not stored");

  // ── 2. catalogue and orders, as the merchant ──
  const products = await withKey(secret, `/merchant/stores/${A.store.slug}/products`);
  assert.equal(products.status, 200, JSON.stringify(products.payload));
  assert.ok(JSON.stringify(products.payload).includes(A.product.id), "reads his catalogue");
  const order = await world.buy(shopper, A);
  const moved = await withKey(
    secret,
    `/merchant/stores/${A.store.slug}/orders/${order.id}/status`,
    { method: "POST", body: { toStatus: "processing", expectedVersion: 1 } }
  );
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  const event = await prisma.orderStatusEvent.findFirstOrThrow({
    where: { orderId: order.id, toStatus: "processing" },
  });
  assert.equal(event.actorKind, "merchant");
  assert.equal(event.actorId, A.merchantId);
  const used = await prisma.storeApiKey.findUniqueOrThrow({ where: { id: key.id } });
  assert.ok(used.lastUsedAt, "last use is recorded");

  // ── 3. not a person's places ──
  const settings = await withKey(secret, `/merchant/stores/${A.store.slug}/market-profile`);
  assert.equal(settings.status, 403);
  assert.equal(code(settings), "API_KEY_NOT_ALLOWED");
  const room = await withKey(secret, `/merchant/stores/${A.store.slug}/plan-switches`);
  assert.equal(code(room), "API_KEY_NOT_ALLOWED", "a member-only route is not a key's");
  const ownKeys = await withKey(secret, keys);
  assert.equal(ownKeys.status, 401, "a key cannot list or make keys");
  const home = await withKey(secret, `/merchant/stores/${A.store.slug}/dashboard/home`);
  assert.equal(home.status, 200, JSON.stringify(home.payload));
  assert.equal(home.payload.home.wallet, null, "the merchant's wallet is his, not a key's");
  const ownerHome = await A.api.request(`/merchant/stores/${A.store.slug}/dashboard/home`);
  assert.notEqual(ownerHome.payload.home.wallet, null, "the owner in person still sees it");

  // ── 4. no other store ──
  const elsewhere = await withKey(secret, `/merchant/stores/${A2.store.slug}/products`);
  assert.equal(elsewhere.status, 403);
  assert.equal(code(elsewhere), "STORE_BOUNDARY_DENIED");

  // ── 5. bad, staff, revoked ──
  const bad = await withKey("cdq_short", `/merchant/stores/${A.store.slug}/products`);
  assert.equal(code(bad), "API_KEY_INVALID");
  const unknown = `cdq_${randomBytes(32).toString("base64url")}`;
  assert.equal(
    code(await withKey(unknown, `/merchant/stores/${A.store.slug}/products`)),
    "API_KEY_INVALID"
  );
  const byStaff = await staffA.request(keys, { method: "POST", body: { name: "x" } });
  assert.ok([401, 403].includes(byStaff.status), `staff cannot make keys (${byStaff.status})`);
  const revoked = await A.api.request(`${keys}/${key.id}`, { method: "DELETE" });
  assert.deepEqual(revoked.payload, { revoked: true });
  const after = await withKey(secret, `/merchant/stores/${A.store.slug}/products`);
  assert.equal(after.status, 401);
  assert.equal(code(after), "API_KEY_REVOKED");

  // ── 6. ten live keys; the minute budget ──
  const made10 = [];
  for (let n = 0; n < 10; n += 1)
    made10.push(await A.api.request(keys, { method: "POST", body: { name: `k${n}` } }));
  assert.ok(made10.every((answer) => answer.status === 201));
  const eleventh = await A.api.request(keys, { method: "POST", body: { name: "k10" } });
  assert.equal(eleventh.status, 409);
  assert.equal(code(eleventh), "API_KEY_LIMIT");
  const busy = made10[0].payload;
  await prisma.$executeRawUnsafe(
    `INSERT INTO storefront_rate_limits (scope, key_hash, window_started_at, attempt_count, updated_at)
     VALUES ('api_key', $1, NOW(), 600, NOW())`,
    createHash("sha256").update(busy.key.id).digest("hex")
  );
  const spent = await withKey(busy.secret, `/merchant/stores/${A.store.slug}/products`);
  assert.equal(spent.status, 429, JSON.stringify(spent.payload));
  console.log("api-keys.integration OK");
} finally {
  await prisma.storeApiKey
    .deleteMany({ where: { store: { slug: { startsWith: testId } } } })
    .catch(() => undefined);
  await world?.unlist();
  server.close();
  await prisma.$disconnect();
}
