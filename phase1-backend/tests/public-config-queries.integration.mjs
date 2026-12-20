/**
 * المرحلة 23 — the storefront's first request costs what it needs, not twice that.
 *
 * Measured on the load database (10,000 stores): `GET /store/:slug/public-config` — the one
 * request every shop page makes first — sent 25 queries to PostgreSQL and answered ~130 a
 * second; most of the server's time went to Prisma's per-query work, not to the database.
 * Eight of the 25 were «may a guest buy here?» asked twice: once inside the storefront config
 * and once more by the route, whose answer replaced the first.
 *
 * The request still answers what the hierarchy says (config.integration.mjs proves the
 * platform → merchant → store chain); here: its cost stays inside a budget.
 *
 * Run: pnpm config:queries
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");

const BUDGET = 17;
const testId = `pcq${Date.now().toString(36)}`;
const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

try {
  const merchant = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر الإعدادات",
    phone: `+9647${String(Date.now()).slice(-9)}`,
    email: `${testId}@codiq.test`,
    password: "PublicConfig!2026",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: `متجر ${testId}`,
      slug: testId,
      defaultSubdomain: testId,
    },
  });
  const read = () => fetch(`${base}/store/${store.slug}/public-config`).then((r) => r.json());
  await read(); // warm: the first request also loads what every later one reuses

  // Every query the app sends passes through the client's one request funnel.
  let queries = 0;
  const send = prisma._request.bind(prisma);
  prisma._request = (...args) => {
    queries += 1;
    return send(...args);
  };
  const config = await read();
  prisma._request = send;

  assert.equal(config.storeSlug, store.slug);
  assert.equal(typeof config.guestCheckout, "boolean", "the guest answer is still in the payload");
  assert.ok(queries <= BUDGET, `public-config sent ${queries} queries (budget ${BUDGET})`);
  console.log(JSON.stringify({ suite: "public-config-queries", status: "passed", queries }));
} finally {
  server.close();
  await prisma.$disconnect();
}
