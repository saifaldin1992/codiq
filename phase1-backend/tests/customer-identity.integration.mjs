/**
 * codiq phase 32 — the customer identity across stores (ق-270, ق-277), and the isolation it
 * must not break.
 *
 *   1. ONE IDENTITY PER PHONE: two stores of two merchants each keep their own customer row for
 *      the same number, and both rows point at one identity; another number is another identity;
 *      no phone, no identity;
 *   2. THE DATABASE OWNS THE POINTER: a changed phone moves the row to that phone's identity, and
 *      a write that points a row at somebody else's identity is recomputed from its own phone;
 *   3. EVERY ROW IS LINKED: no customer with a phone is left without an identity (the backfill
 *      and every creation path);
 *   4. NO STORE SEES ANOTHER'S CUSTOMER: the shared phone searched in store A finds A's row only;
 *      A cannot block B's customer; no response carries the identity;
 *   5. NO ROUTE READS IT: the identity is named nowhere in the server source.
 */
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startJsonApp } from "./helpers/json-app.mjs";

const testId = `cident-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
process.env.SESSION_JWT_SECRET = "customer-identity-test-secret-only-not-for-production";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");

const { server, request } = await startJsonApp(createApp, prisma);

const password = "IdentityPass123!Strong";
const makeStore = (tag, phonePrefix) =>
  merchantWithOneStore(request, prisma, {
    testId,
    tag,
    phone: `${phonePrefix}${suffix}`,
    password,
  });

const addCustomer = (store, fullName, phone) =>
  request(`/merchant/stores/${store.slug}/customers/manual`, {
    method: "POST",
    token: store.token,
    body: { fullName, phone },
  });

const identityOf = async (id) =>
  (await prisma.customer.findUniqueOrThrow({ where: { id }, select: { identityId: true } }))
    .identityId;

async function serverSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return serverSourceFiles(full);
      return /\.(ts|mjs|js)$/.test(entry.name) ? [full] : [];
    })
  );
  return nested.flat();
}

try {
  const storeA = await makeStore("a", "077");
  const storeB = await makeStore("b", "075");
  const shared = `0780${suffix.slice(-7)}`;
  const other = `0781${suffix.slice(-7)}`;

  // 1. One identity per phone, kept by each store as its own row.
  const inA = await addCustomer(storeA, "زبون في أ", shared);
  const inB = await addCustomer(storeB, "زبون في ب", shared);
  const elsewhere = await addCustomer(storeA, "زبون آخر", other);
  for (const created of [inA, inB, elsewhere]) {
    assert.equal(created.status, 201, JSON.stringify(created.payload));
  }
  const [idA, idB, idOther] = await Promise.all(
    [inA, inB, elsewhere].map((r) => identityOf(r.payload.customer.id))
  );
  assert.ok(idA, "a customer with a phone has an identity");
  assert.equal(idA, idB, "the same number in two stores is one identity");
  assert.notEqual(idA, idOther, "another number is another identity");
  assert.notEqual(inA.payload.customer.id, inB.payload.customer.id, "each store keeps its own row");
  const phoneless = await prisma.customer.create({
    data: { storeId: storeA.id, fullName: "بلا هاتف", isGuest: true },
    select: { identityId: true },
  });
  assert.equal(phoneless.identityId, null, "no phone, no identity");

  // 2. The database owns the pointer.
  await prisma.customer.update({
    where: { id: elsewhere.payload.customer.id },
    data: { identityId: idA },
  });
  assert.equal(
    await identityOf(elsewhere.payload.customer.id),
    idOther,
    "a row cannot be pointed at somebody else's identity"
  );
  const moved = `+964782${suffix.slice(-7)}`;
  await prisma.customer.update({
    where: { id: elsewhere.payload.customer.id },
    data: { phoneNormalized: moved },
  });
  const movedIdentity = await identityOf(elsewhere.payload.customer.id);
  assert.ok(movedIdentity && movedIdentity !== idOther, "a changed phone moves to its identity");
  const movedRow = await prisma.customerIdentity.findUniqueOrThrow({
    where: { id: movedIdentity },
    select: { phoneNormalized: true },
  });
  assert.equal(movedRow.phoneNormalized, moved);

  // 3. Every row with a phone is linked.
  const [{ unlinked }] = await prisma.$queryRaw`
    SELECT count(*)::int AS unlinked FROM customers c
    LEFT JOIN customer_identities i ON i.id = c.identity_id
    WHERE c.phone_normalized IS NOT NULL
      AND (c.identity_id IS NULL OR i.phone_normalized IS DISTINCT FROM c.phone_normalized)`;
  assert.equal(unlinked, 0, "no customer with a phone is left off its identity");

  // 4. No store sees another's customer.
  const search = await request(
    `/merchant/stores/${storeA.slug}/customers?q=${encodeURIComponent(shared)}`,
    { token: storeA.token }
  );
  assert.equal(search.status, 200, JSON.stringify(search.payload));
  const found = JSON.stringify(search.payload);
  assert.ok(found.includes(inA.payload.customer.id), "store A finds its own customer");
  assert.ok(!found.includes(inB.payload.customer.id), "store A never finds B's customer");
  const crossBlock = await request(
    `/merchant/stores/${storeA.slug}/customers/${inB.payload.customer.id}`,
    { method: "PATCH", token: storeA.token, body: { isActive: false } }
  );
  assert.equal(crossBlock.status, 404, JSON.stringify(crossBlock.payload));
  const crossStore = await request(`/merchant/stores/${storeB.slug}/customers`, {
    token: storeA.token,
  });
  assert.ok([403, 404].includes(crossStore.status), "A cannot open B's directory");
  for (const body of [inA, inB, elsewhere, search, crossBlock, crossStore]) {
    const text = JSON.stringify(body.payload);
    assert.ok(!text.includes(idA) && !/identity/i.test(text), "no response names the identity");
  }

  // 5. Named nowhere in the server source but two readers, each by the owner's decision.
  //    ق-365 «موثوقيّة الزبون» counts a phone's delivery outcomes across stores and returns
  //    counts only (its own test holds that). ق-366 is the owner's own customers page, reached
  //    by the owner in person and nobody else. Neither grants the customer anything, so neither
  //    is the «grants something across stores» the identity's migration warned about.
  const sourceRoot = path.resolve(import.meta.dirname, "../src");
  const SANCTIONED = new Set([
    path.join(sourceRoot, "services/orders/customer-reliability.ts"),
    path.join(sourceRoot, "modules/platform-customers/service.ts"),
  ]);
  const readers = [];
  for (const file of await serverSourceFiles(sourceRoot)) {
    const text = await readFile(file, "utf8");
    if (/identityId|identity_id|customerIdentit|customer_identities/.test(text) && !SANCTIONED.has(file))
      readers.push(file);
  }
  assert.deepEqual(readers, [], "the identity is not read by any other route");

  console.log(JSON.stringify({ suite: "customer-identity", status: "passed" }));
} finally {
  await prisma.$executeRaw`DELETE FROM customers WHERE store_id IN (
    SELECT id FROM stores WHERE slug LIKE ${`${testId}-%`})`.catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
