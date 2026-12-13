/**
 * Ideas study ع-3 — roles the store names itself:
 *
 *   the merchant makes «خدمة العملاء» from a set of codes; team.manage, an unknown code, no code
 *   at all, or a name the store already uses are refused. A staff member given the role holds
 *   exactly its codes (store_staff's own four are gone) on his next sign-in, and editing the
 *   role changes what he may do on his very next request. A role in use cannot be deleted;
 *   moving the member to a built-in role drops the store role. Another store cannot hand out
 *   this store's role, an employee without team.manage cannot read the roles, and a store
 *   manager cannot put into a role — or hand out by one — a code he is denied himself.
 *
 * Run: pnpm custom-roles:test
 */
import assert from "node:assert/strict";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startTestApi } from "./helpers/json-app.mjs";

const testId = `roles-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "custom-roles-test-secret-only-not-for-production"
);
const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;

try {
  const a = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(5),
    password: "CustomRolesA!2026",
  });
  const b = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(6),
    password: "CustomRolesB!2026",
  });
  const as =
    (token) =>
    (path, init = {}) =>
      request(path, { ...init, token });
  const A = as(a.token);
  const B = as(b.token);

  async function hire(who, label, roleCode) {
    const email = `${testId}.${label}@codiq.test`;
    const password = `roles-${label}-temp-pass-2026`;
    const made = await as(who.token)(`/merchant/stores/${who.slug}/team`, {
      method: "POST",
      body: { email, displayName: "موظف", temporaryPassword: password, roleCode },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    await prisma.staff.updateMany({ where: { email }, data: { passwordSetByProvisionerAt: null } });
    const signIn = async () => {
      const login = await request(`/auth/staff/stores/${who.slug}/login`, {
        method: "POST",
        body: { email, password },
      });
      assert.ok(login.payload?.accessToken, JSON.stringify(login.payload));
      return as(login.payload.accessToken);
    };
    return { id: made.payload.membership.id, signIn };
  }

  const roles = `/merchant/stores/${a.slug}/staff-roles`;
  const empty = await A(roles);
  assert.equal(empty.status, 200, JSON.stringify(empty.payload));
  assert.deepEqual(empty.payload.roles, [], "no store role until the merchant makes one");

  const codes = ["orders.view", "customers.view", "messages.reply"];
  const made = await A(roles, {
    method: "POST",
    body: { name: "خدمة العملاء", permissions: codes },
  });
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const role = made.payload.role;
  assert.deepEqual(role.permissions, [...codes].sort());
  assert.equal(role.memberCount, 0);

  for (const permissions of [["team.manage"], ["orders.fly"], []]) {
    const refused = await A(roles, { method: "POST", body: { name: "دور آخر", permissions } });
    assert.equal(refused.status, 422, `refused: ${JSON.stringify(permissions)}`);
  }
  const twin = await A(roles, {
    method: "POST",
    body: { name: "  خدمة العملاء ", permissions: ["orders.view"] },
  });
  assert.equal(twin.status, 409, "a name the store already uses");

  const clerk = await hire(a, "clerk", "store_staff");
  const assign = (who, membershipId, roleId) =>
    as(who.token)(`/merchant/stores/${who.slug}/team/${membershipId}/custom-role`, {
      method: "PUT",
      body: { roleId },
    });
  const given = await assign(a, clerk.id, role.id);
  assert.equal(given.status, 200, JSON.stringify(given.payload));
  assert.deepEqual(given.payload.membership.customRole, { id: role.id, name: "خدمة العملاء" });
  assert.deepEqual(
    given.payload.membership.permissions,
    [...codes].sort(),
    "the role's codes only"
  );

  const E = await clerk.signIn();
  const products = `/merchant/stores/${a.slug}/catalog/products`;
  assert.equal((await E(`/merchant/stores/${a.slug}/orders`)).status, 200, "orders.view held");
  assert.equal((await E(products)).status, 403, "store_staff's catalog view is not in the role");
  assert.equal((await E(roles)).status, 403, "reading the roles is team.manage");

  const widened = await A(`${roles}/${role.id}`, {
    method: "PATCH",
    body: { permissions: [...codes, "catalog.products.view"] },
  });
  assert.equal(widened.status, 200, JSON.stringify(widened.payload));
  assert.equal(widened.payload.role.memberCount, 1);
  assert.equal((await E(products)).status, 200, "the edit holds on his very next request");

  const inUse = await A(`${roles}/${role.id}`, { method: "DELETE" });
  assert.equal(inUse.status, 409, "a role someone holds is not deleted");
  assert.equal(inUse.payload.error.code, "STORE_ROLE_IN_USE");

  const other = await hire(b, "other", "store_staff");
  assert.equal((await assign(b, other.id, role.id)).status, 404, "B cannot hand out A's role");
  assert.ok([403, 404].includes((await B(roles)).status), "B does not reach A's roles");

  const promoted = await A(`/merchant/stores/${a.slug}/team/${clerk.id}`, {
    method: "PATCH",
    body: { roleCode: "store_manager" },
  });
  assert.equal(promoted.status, 200, JSON.stringify(promoted.payload));
  assert.equal(
    promoted.payload.membership.customRole,
    null,
    "a built-in role drops the store role"
  );
  const back = await A(`/merchant/stores/${a.slug}/team/${clerk.id}`, {
    method: "PATCH",
    body: { roleCode: "store_staff" },
  });
  assert.equal(back.status, 200);
  assert.ok(back.payload.membership.permissions.includes("pos.sell"), "store_staff's own codes");

  const boss = await hire(a, "boss", "store_manager");
  const denied = await A(`/merchant/stores/${a.slug}/team/${boss.id}/overrides`, {
    method: "PUT",
    body: { overrides: [{ permissionCode: "messages.reply", effect: "deny" }] },
  });
  assert.equal(denied.status, 200, JSON.stringify(denied.payload));
  const M = await boss.signIn();
  const beyond = await M(roles, {
    method: "POST",
    body: { name: "ردود", permissions: ["messages.reply"] },
  });
  assert.equal(beyond.status, 403, "a manager cannot put in a code he is denied");
  const viaRole = await M(`/merchant/stores/${a.slug}/team/${clerk.id}/custom-role`, {
    method: "PUT",
    body: { roleId: role.id },
  });
  assert.equal(viaRole.status, 403, "…nor hand it out through a role");
  const mine = await M(roles, {
    method: "POST",
    body: { name: "طلبات", permissions: ["orders.view", "orders.update"] },
  });
  assert.equal(mine.status, 201, "within his own codes he may");

  const gone = await A(`${roles}/${role.id}`, { method: "DELETE" });
  assert.equal(gone.status, 204, "free once nobody holds it");
  const left = await A(roles);
  assert.deepEqual(
    left.payload.roles.map((r) => r.name),
    ["طلبات"]
  );

  console.log("ع-3 custom roles: all checks passed");
} finally {
  server.close();
  await prisma.$disconnect();
}
