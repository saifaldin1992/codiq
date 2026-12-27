/**
 * و-2 / و-3 (ق-366) — the owner's page of the platform's customers, keyed by phone.
 *
 *   1. The owner alone: no session, a merchant, and a platform staff member are all turned away.
 *   2. One row per phone: a phone in two stores and in the market is ONE row with its internal
 *      number, two stores, its orders, and «has a market account»; a shopper who never bought
 *      from a store is a row with no internal number yet.
 *   3. The search takes the phone as typed (07…, +964…, a fragment) or the internal number; two
 *      letters are 422 INVALID_CUSTOMER_SEARCH.
 *   4. One internal number in full: its phone, the stores it bought from and its name in each, its
 *      delivery record, its market account, and the stores that looked it up.
 *   5. An unknown internal number is 404; a malformed one 422.
 *   6. The export is a CSV of the same rows, Excel-safe (a leading «+» is guarded).
 *   7. The list is newest first and pages by cursor without repeating a row; junk is 400.
 *
 * Run: pnpm platform-customers:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken, supervisorToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `pcu${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { merchantWithOneStore, storeOrderMaker } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "platform-customers-test-secret-only-not-for-production"
);
const codeOf = (result) => [result.status, result.payload?.error?.code];
const shopperIds = [];
const startedAt = new Date();

try {
  const owner = await platformOwnerToken(request, testId);
  const storeOf = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "Customers!2026",
    });
  const [a, b] = [await storeOf("a", 1), await storeOf("b", 2)];

  const phoneX = `+96477${digits}1`;
  const phoneZ = `+96477${digits}9`;
  const customerAt = (store, phone, fullName) =>
    prisma.customer.create({
      data: { storeId: store.id, fullName, isGuest: true, phone, phoneNormalized: phone },
    });
  const makers = new Map();
  const orderFor = (store, customer, status) => {
    if (!makers.has(store.id))
      makers.set(store.id, storeOrderMaker(prisma, store.id, `${testId}-${store.id.slice(0, 6)}`));
    return makers.get(store.id)({ customerId: customer.id, status });
  };
  // 51 shoppers sharing a prefix, older than everything below: one page and one more.
  // Each digit shifted by five, so no fragment of X's or Z's number falls inside these.
  const shifted = [...digits.slice(-6)].map((d) => (Number(d) + 5) % 10).join("");
  const batch = `+96479${shifted}`;
  const crowd = Array.from({ length: 51 }, (_, i) => `${batch}${String(i).padStart(2, "0")}`);
  await prisma.shopper.createMany({ data: crowd.map((phone) => ({ phoneNormalized: phone })) });
  shopperIds.push(
    ...(await prisma.shopper.findMany({ where: { phoneNormalized: { in: crowd } } })).map(
      (row) => row.id
    )
  );
  const xAtA = await customerAt(a, phoneX, "علي في المتجر الأوّل");
  const xAtB = await customerAt(b, phoneX, "أبو حسن");
  await orderFor(a, xAtA, "new");
  await orderFor(a, xAtA, "new");
  await orderFor(b, xAtB, "new");
  for (const phone of [phoneX, phoneZ])
    shopperIds.push(
      (await prisma.shopper.create({ data: { phoneNormalized: phone, fullName: "متسوّق" } })).id
    );
  const identity = await prisma.customerIdentity.findUniqueOrThrow({
    where: { phoneNormalized: phoneX },
  });
  await prisma.customerReliabilityLookup.create({
    data: {
      storeId: b.id,
      actorKind: "merchant",
      actorId: (await prisma.store.findUniqueOrThrow({ where: { id: b.id } })).merchantId,
      phoneNormalized: phoneX,
      source: "manual_order",
    },
  });

  // 1. The owner alone.
  const merchantToken = a.token;
  const staffToken = await supervisorToken(prisma, testId);
  for (const token of [undefined, merchantToken, staffToken]) {
    for (const path of [
      "/platform/customers",
      "/platform/customers/export.csv",
      `/platform/customers/${identity.id}`,
    ]) {
      const refused = await fetch(`${base}${path}`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      assert.ok([401, 403].includes(refused.status), `${path} refused (${refused.status})`);
    }
  }

  // 2 + 3. One row per phone, found as typed.
  const search = (q) => request(`/platform/customers?q=${encodeURIComponent(q)}`, { token: owner });
  const local = `0${phoneX.slice(4)}`;
  for (const q of [local, phoneX, phoneX.slice(-6), identity.id.toUpperCase()]) {
    const found = await search(q);
    assert.equal(found.status, 200, JSON.stringify(found.payload));
    assert.equal(found.payload.total, 1, `${q} finds one row`);
    const [row] = found.payload.customers;
    assert.equal(row.phone, phoneX);
    assert.equal(row.internalId, identity.id);
    assert.equal(row.marketAccount, true);
    assert.equal(row.stores, 2);
    assert.equal(row.orders, 3);
    assert.ok(row.lastOrderAt && row.firstSeenAt);
  }
  const onlyShopper = await search(phoneZ);
  assert.equal(onlyShopper.payload.total, 1);
  assert.deepEqual(
    [onlyShopper.payload.customers[0].internalId, onlyShopper.payload.customers[0].orders],
    [null, 0]
  );
  const both = await search(`77${digits}`);
  assert.deepEqual(
    both.payload.customers.map((row) => row.phone).sort(),
    [phoneX, phoneZ].sort(),
    "a fragment finds both, once each"
  );
  assert.deepEqual(codeOf(await search("ab")), [422, "INVALID_CUSTOMER_SEARCH"]);
  // Newest first, a page at a time: the cursor resumes after the last row, never repeating one.
  const all = await request("/platform/customers", { token: owner });
  assert.equal(all.status, 200);
  assert.equal(all.payload.customers[0].phone, phoneZ, "the newest phone leads");
  const first = await search(batch.slice(4));
  assert.deepEqual([first.payload.total, first.payload.customers.length], [51, 50]);
  assert.ok(first.payload.nextCursor, "a second page");
  const next = await request(
    `/platform/customers?q=${batch.slice(4)}&cursor=${encodeURIComponent(first.payload.nextCursor)}`,
    { token: owner }
  );
  assert.equal(next.status, 200);
  assert.equal(next.payload.nextCursor, null, "and no third");
  assert.deepEqual(
    [...first.payload.customers, ...next.payload.customers].map((row) => row.phone).sort(),
    [...crowd].sort(),
    "every row once"
  );
  assert.deepEqual(
    codeOf(await request("/platform/customers?cursor=junk", { token: owner })),
    [400, "INVALID_CURSOR"]
  );

  // 4. One internal number in full.
  const detail = await request(`/platform/customers/${identity.id}`, { token: owner });
  assert.equal(detail.status, 200, JSON.stringify(detail.payload));
  assert.equal(detail.payload.phone, phoneX);
  assert.deepEqual(
    detail.payload.stores.map((row) => [row.storeSlug, row.name, row.orders]),
    [
      [a.slug, "علي في المتجر الأوّل", 2],
      [b.slug, "أبو حسن", 1],
    ]
  );
  assert.equal(detail.payload.marketAccount.name, "متسوّق");
  assert.equal(detail.payload.reliability.rated, false);
  assert.equal(detail.payload.lookups.total, 1);
  assert.deepEqual(
    detail.payload.lookups.recent.map((row) => [row.storeSlug, row.source]),
    [[b.slug, "manual_order"]]
  );

  // 5. Unknown and malformed.
  const unknown = await request(`/platform/customers/${crypto.randomUUID()}`, { token: owner });
  assert.deepEqual(codeOf(unknown), [404, "CUSTOMER_IDENTITY_NOT_FOUND"]);
  assert.equal((await request("/platform/customers/not-a-uuid", { token: owner })).status, 422);

  // 6. The export.
  const file = await fetch(`${base}/platform/customers/export.csv?q=${digits}`, {
    headers: { authorization: `Bearer ${owner}` },
  });
  assert.equal(file.status, 200);
  assert.match(file.headers.get("content-type"), /text\/csv/);
  assert.match(file.headers.get("content-disposition"), /attachment/);
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "a BOM, so Excel reads Arabic");
  const lines = bytes.subarray(3).toString("utf8").trim().split("\r\n");
  assert.equal(lines.length, 3, "a header and the two phones");
  assert.ok(lines.some((line) => line.startsWith(`'${phoneX},${identity.id},نعم,2,3,`)));
  assert.ok(lines.some((line) => line.startsWith(`'${phoneZ},,نعم,0,0,`)));
  const badFile = await fetch(`${base}/platform/customers/export.csv?q=ab`, {
    headers: { authorization: `Bearer ${owner}` },
  });
  assert.equal(badFile.status, 422);
  // ق-546: the file taken is in the platform's record, once, without the number searched for.
  const taken = await prisma.platformAuditEvent.findMany({
    where: { action: "customers_exported", createdAt: { gte: startedAt } },
  });
  assert.deepEqual(
    taken.map(({ actorKind, entityLabel, metadata }) => [actorKind, entityLabel, metadata]),
    [["platform_owner", "زبائن المنصّة", { searched: true }]]
  );

  console.log(JSON.stringify({ suite: "platform-customers", status: "passed" }));
} finally {
  await prisma.shopper.deleteMany({ where: { id: { in: shopperIds } } }).catch(() => undefined);
  await prisma.platformStaff
    .deleteMany({ where: { email: { startsWith: testId } } })
    .catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
