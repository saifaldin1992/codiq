/**
 * Ideas study ت-2 — the customer groups a merchant keeps by hand:
 *
 *   a name is unique per store whatever its case or spaces (409) and never empty (422); members
 *   are the store's own customers only (another store's customer is refused, a repeat is a no-op);
 *   the directory narrows to a group and names each row's groups; a rename shows at once; another
 *   store neither sees the group nor changes it nor filters by it; deleting a group keeps its
 *   customers; and a store holds at most fifty groups.
 *
 * Run: pnpm customer-groups:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `cgroup-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "customer-groups-test-secret-only-not-for-production"
);
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(7),
    password: "CustomerGroupsA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(8),
    password: "CustomerGroupsB!2026",
  });
  const customer = (store, fullName) =>
    prisma.customer.create({ data: { storeId: store.id, fullName, isGuest: true } });
  const [c1, c2, c3] = await Promise.all(["أحمد", "زينب", "علي"].map((n) => customer(a, n)));
  const foreign = await customer(b, "زبون متجر آخر");

  const groups = (who) => `/merchant/stores/${who.slug}/customer-groups`;
  const call = (who, path, method = "GET", body) =>
    request(path, { method, token: who.token, ...(body ? { body } : {}) });

  const created = await call(a, groups(a), "POST", { name: "VIP" });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const vip = created.payload.group;
  const twin = await call(a, groups(a), "POST", { name: "  vip " });
  assert.equal(twin.status, 409, JSON.stringify(twin.payload));
  assert.equal(twin.payload.error?.code ?? twin.payload.code, "CUSTOMER_GROUP_NAME_TAKEN");
  assert.equal((await call(a, groups(a), "POST", { name: "   " })).status, 422);
  const sameNameElsewhere = await call(b, groups(b), "POST", { name: "VIP" });
  assert.equal(sameNameElsewhere.status, 201, "another store may use the same name");

  const members = `${groups(a)}/${vip.id}/members`;
  const added = await call(a, members, "PUT", { add: [c1.id, c2.id] });
  assert.equal(added.status, 200, JSON.stringify(added.payload));
  assert.equal(added.payload.group.memberCount, 2);
  const again = await call(a, members, "PUT", { add: [c1.id] });
  assert.equal(again.payload.group.memberCount, 2, "a repeat is a no-op");
  const stranger = await call(a, members, "PUT", { add: [foreign.id] });
  assert.equal(stranger.status, 422, "another store's customer is refused");

  const listed = await call(a, groups(a));
  assert.deepEqual(
    listed.payload.groups.map((g) => [g.name, g.memberCount]),
    [["VIP", 2]]
  );

  const directory = async (who, params) => {
    const answer = await call(
      who,
      `/merchant/stores/${who.slug}/customers?${new URLSearchParams(params).toString()}`
    );
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
    return answer.payload.customers;
  };
  const inVip = await directory(a, { group: vip.id });
  assert.deepEqual(inVip.map((row) => row.id).sort(), [c1.id, c2.id].sort());
  assert.deepEqual(inVip[0].groups, [{ id: vip.id, name: "VIP" }], "each row names its groups");
  const everyone = await directory(a, {});
  assert.deepEqual(everyone.find((row) => row.id === c3.id).groups, []);

  await call(a, members, "PUT", { remove: [c1.id] });
  const renamed = await call(a, `${groups(a)}/${vip.id}`, "PATCH", { name: "كبار العملاء" });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.payload));
  const after = await directory(a, { group: vip.id });
  assert.deepEqual(
    after.map((row) => row.id),
    [c2.id]
  );
  assert.equal(after[0].groups[0].name, "كبار العملاء", "a rename shows at once");

  // another store: does not see it, cannot change it, cannot filter by it
  assert.deepEqual(
    (await call(b, groups(b))).payload.groups.map((g) => g.name),
    ["VIP"],
    "store B sees only its own group"
  );
  assert.equal(
    (await call(b, `${groups(b)}/${vip.id}/members`, "PUT", { add: [foreign.id] })).status,
    404
  );
  assert.equal((await call(b, `${groups(b)}/${vip.id}`, "PATCH", { name: "x" })).status, 404);
  assert.equal((await call(b, `${groups(b)}/${vip.id}`, "DELETE")).status, 404);
  assert.deepEqual(await directory(b, { group: vip.id }), []);
  const bad = await call(a, `/merchant/stores/${a.slug}/customers?group=nope`);
  assert.equal(bad.status, 422, JSON.stringify(bad.payload));

  const gone = await call(a, `${groups(a)}/${vip.id}`, "DELETE");
  assert.equal(gone.status, 204);
  assert.equal(await prisma.customer.count({ where: { storeId: a.id } }), 3, "customers stay");
  assert.deepEqual(await directory(a, { group: vip.id }), []);

  for (let index = 0; index < 50; index += 1) {
    const made = await call(a, groups(a), "POST", { name: `مجموعة ${index}` });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
  }
  const over = await call(a, groups(a), "POST", { name: "الحادية والخمسون" });
  assert.equal(over.status, 409, JSON.stringify(over.payload));
  assert.equal(over.payload.error?.code ?? over.payload.code, "CUSTOMER_GROUP_LIMIT");

  console.log(JSON.stringify({ suite: "customer-groups", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
