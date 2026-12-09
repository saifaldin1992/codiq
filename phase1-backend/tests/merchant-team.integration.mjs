/**
 * codiq phase 32 — the merchant's own team (ق-270, ق-276), positive and negative on the API.
 *
 *   1. ONLY THE OWNER builds the team; an address already on the platform is refused (consent);
 *   2. A MANAGER signs in at any of the merchant's stores, holds the full store permission set in
 *      each, moves between them — and opens nothing of another merchant, nor the merchant's money
 *      or team;
 *   3. AN ACCOUNTANT lands on finance, reads the report, wallet and settlements — and opens no
 *      store surface, not even the team room;
 *   4. A STORE EMPLOYEE never reaches the merchant's routes;
 *   5. PAUSE, ROLE CHANGE and REMOVAL end the member's sessions on his next request; removal
 *      releases the address when nothing else employs him (ق-227);
 *   6. Members take plan seats.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startJsonApp } from "./helpers/json-app.mjs";

const testId = `mteam-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
process.env.SESSION_JWT_SECRET = "merchant-team-test-secret-only-not-for-production";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testDatabaseUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = testDatabaseUrl;
process.env.CODIQ_POSTGRES_URL = testDatabaseUrl;

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");
const { merchantUsage } = await import("../src/services/entitlement/usage.ts");

const { server, request } = await startJsonApp(createApp, prisma);

const password = "TeamPass123!Strong";
async function makeMerchant(tag, phonePrefix) {
  const email = `${testId}.${tag}@codiq.test`;
  const registered = await registerMerchantDirect({
    ownerName: "صاحب المتجر",
    businessName: `تاجر ${tag}`,
    phone: `${phonePrefix}${suffix}`,
    email,
    password,
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const merchantId = registered.payload.account.id;
  const stores = [];
  for (const n of [1, 2]) {
    stores.push(
      await prisma.store.create({
        data: {
          merchantId,
          name: `متجر ${tag}${n}`,
          slug: `${testId}-${tag}${n}`,
          defaultSubdomain: `${testId}-${tag}${n}`,
        },
        select: { id: true, slug: true },
      })
    );
  }
  const login = await request("/auth/merchant/login", {
    method: "POST",
    body: { identifier: email, password },
  });
  assert.ok(login.payload?.accessToken, `merchant ${tag} signs in`);
  return { merchantId, stores, token: login.payload.accessToken };
}

const staffLogin = (storeSlug, email, pass = password) =>
  request(`/auth/staff/stores/${storeSlug}/login`, {
    method: "POST",
    body: { email, password: pass },
  });

/** Adds a member, signs him in, and replaces the owner's password as the member must. */
async function seat(owner, tag, roleCode) {
  const email = `${testId}.${tag}@codiq.test`;
  const added = await request("/merchant/team", {
    method: "POST",
    token: owner.token,
    body: { email, displayName: `عضو ${tag}`, temporaryPassword: "Provision123!", roleCode },
  });
  assert.equal(added.status, 201, JSON.stringify(added.payload));
  const first = await staffLogin(owner.stores[0].slug, email, "Provision123!");
  assert.equal(first.status, 200, JSON.stringify(first.payload));
  assert.equal(first.payload.mustChangePassword, true, "the owner's password is provisional");
  const changed = await request("/auth/password", {
    method: "POST",
    token: first.payload.accessToken,
    body: { currentPassword: "Provision123!", newPassword: password },
  });
  assert.equal(changed.status, 200, JSON.stringify(changed.payload));
  const signedIn = await staffLogin(owner.stores[0].slug, email);
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.payload));
  return { id: added.payload.member.id, email, token: signedIn.payload.accessToken, signedIn };
}

const summary = {};
try {
  const owner = await makeMerchant("own", "+96477");
  const other = await makeMerchant("oth", "+96478");

  // ── 1. the owner builds the team ───────────────────────────────────────────
  const manager = await seat(owner, "mgr", "manager");
  const accountant = await seat(owner, "acc", "accountant");
  const team = await request("/merchant/team", { token: owner.token });
  assert.equal(team.status, 200);
  assert.deepEqual(
    team.payload.members.map((m) => m.roleCode),
    ["manager", "accountant"],
    "the owner sees his team"
  );
  // A store employee of this merchant, for the negatives below.
  const storeStaffEmail = `${testId}.emp@codiq.test`;
  const hired = await request(`/merchant/stores/${owner.stores[0].slug}/team`, {
    method: "POST",
    token: owner.token,
    body: {
      email: storeStaffEmail,
      displayName: "موظف المتجر",
      temporaryPassword: "Provision123!",
      roleCode: "store_manager",
    },
  });
  assert.equal(hired.status, 201, JSON.stringify(hired.payload));
  const taken = await request("/merchant/team", {
    method: "POST",
    token: owner.token,
    body: {
      email: storeStaffEmail,
      displayName: "موظف",
      temporaryPassword: "Provision123!",
      roleCode: "manager",
    },
  });
  assert.equal(taken.status, 409, "ق-228: an existing person is not attached without consent");
  assert.equal(taken.payload.error.code, "STAFF_EMAIL_ALREADY_REGISTERED");
  for (const [who, token] of [
    ["the manager", manager.token],
    ["the accountant", accountant.token],
  ]) {
    const tries = await request("/merchant/team", { token });
    assert.equal(tries.status, 403, `${who} cannot see or build the team`);
  }

  // ── 2. the manager ─────────────────────────────────────────────────────────
  const [s1, s2] = owner.stores;
  assert.match(manager.signedIn.payload.redirectTo, /\/staff\/stores\/.+\/dashboard$/);
  for (const path of ["products", "team", "orders"]) {
    const read = await request(`/merchant/stores/${s1.slug}/${path}`, { token: manager.token });
    assert.equal(read.status, 200, `manager reads ${path}: ${JSON.stringify(read.payload)}`);
  }
  const stores = await request("/merchant/team/stores", { token: manager.token });
  assert.deepEqual(
    stores.payload.stores.map((s) => s.slug).sort(),
    [s1.slug, s2.slug].sort(),
    "the manager sees every store of his merchant"
  );
  const moved = await request("/merchant/team/stores/switch", {
    method: "POST",
    token: manager.token,
    body: { storeSlug: s2.slug },
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.payload));
  const atS2 = moved.payload.accessToken;
  assert.equal(
    (await request(`/merchant/stores/${s2.slug}/products`, { token: atS2 })).status,
    200
  );
  const direct = await staffLogin(s2.slug, manager.email);
  assert.equal(direct.status, 200, "…or signs in there directly");
  const foreign = await request("/merchant/team/stores/switch", {
    method: "POST",
    token: manager.token,
    body: { storeSlug: other.stores[0].slug },
  });
  assert.equal(foreign.status, 404, "another merchant's store is not his to switch to");
  assert.ok(
    [401, 404].includes((await staffLogin(other.stores[0].slug, manager.email)).status),
    "…nor to sign in at"
  );
  const crossed = await request(`/merchant/stores/${other.stores[0].slug}/products`, {
    token: manager.token,
  });
  assert.equal(crossed.status, 403, "…nor to read with his session");
  for (const path of ["/merchant/finance/wallet", "/merchant/finance/report"]) {
    assert.equal(
      (await request(path, { token: manager.token })).status,
      403,
      `the manager does not read ${path}`
    );
  }

  // ── 3. the accountant ──────────────────────────────────────────────────────
  assert.match(
    accountant.signedIn.payload.redirectTo,
    /\/dashboard\/finance$/,
    "he lands on finance"
  );
  for (const path of [
    "/merchant/finance/wallet",
    "/merchant/finance/report",
    "/merchant/finance/settlements",
  ]) {
    const read = await request(path, { token: accountant.token });
    assert.equal(read.status, 200, `accountant reads ${path}: ${JSON.stringify(read.payload)}`);
  }
  for (const path of ["products", "orders", "customers", "team", "team-messages"]) {
    const read = await request(`/merchant/stores/${s1.slug}/${path}`, { token: accountant.token });
    assert.equal(read.status, 403, `the accountant opens no store surface (${path})`);
  }
  assert.equal(
    (await request("/merchant/team/stores", { token: accountant.token })).status,
    403,
    "the accountant does not move between stores"
  );

  // ── 4. a store employee ────────────────────────────────────────────────────
  const employee = await staffLogin(s1.slug, storeStaffEmail, "Provision123!");
  const employeeToken = employee.payload.accessToken;
  await request("/auth/password", {
    method: "POST",
    token: employeeToken,
    body: { currentPassword: "Provision123!", newPassword: password },
  });
  const employeeAgain = (await staffLogin(s1.slug, storeStaffEmail)).payload.accessToken;
  const scoped = await request("/merchant/finance/wallet", { token: employeeAgain });
  assert.equal(scoped.status, 403, "a store manager is not the merchant's accountant");
  assert.equal(scoped.payload.error.code, "MERCHANT_SCOPE_DENIED");

  // ── 6. seats ───────────────────────────────────────────────────────────────
  const usage = await merchantUsage(prisma, owner.merchantId);
  assert.equal(usage.max_staff, 3, "two members and one store employee take three seats");

  // ── 5. pause, role change, removal ─────────────────────────────────────────
  const pause = await request(`/merchant/team/${manager.id}`, {
    method: "PATCH",
    token: owner.token,
    body: { isActive: false },
  });
  assert.equal(pause.status, 200, JSON.stringify(pause.payload));
  assert.equal(
    (await request(`/merchant/stores/${s1.slug}/products`, { token: manager.token })).status,
    401,
    "a paused manager is out on his next request"
  );
  assert.equal((await staffLogin(s1.slug, manager.email)).status, 404, "…and cannot sign in");
  await request(`/merchant/team/${manager.id}`, {
    method: "PATCH",
    token: owner.token,
    body: { isActive: true },
  });
  const back = await staffLogin(s1.slug, manager.email);
  assert.equal(back.status, 200, "resumed, he signs in again");
  await request(`/merchant/team/${manager.id}`, {
    method: "PATCH",
    token: owner.token,
    body: { roleCode: "accountant" },
  });
  assert.equal(
    (await request(`/merchant/stores/${s1.slug}/products`, { token: back.payload.accessToken }))
      .status,
    401,
    "a role change ends the open session"
  );
  const removed = await request(`/merchant/team/${accountant.id}`, {
    method: "DELETE",
    token: owner.token,
  });
  assert.equal(removed.status, 200, JSON.stringify(removed.payload));
  assert.equal(
    (await request("/merchant/finance/wallet", { token: accountant.token })).status,
    401,
    "a removed accountant is out"
  );
  const released = await prisma.staff.findFirst({
    where: { email: accountant.email },
    select: { deletedAt: true },
  });
  assert.ok(released.deletedAt, "ق-227: nothing employs him, so the address is released");
  assert.equal(
    (await request("/merchant/team", { token: owner.token })).payload.members.length,
    1,
    "the removed member leaves the list"
  );
  assert.equal(
    await prisma.merchantTeamEvent.count({ where: { merchantId: owner.merchantId } }),
    6,
    "every change is recorded: two added, paused, resumed, role changed, removed"
  );
  summary.ok = true;
} finally {
  server.close();
  await prisma.$disconnect();
}
console.log(JSON.stringify({ suite: "merchant-team", ...summary }));
