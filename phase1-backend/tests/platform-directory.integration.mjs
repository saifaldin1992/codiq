/**
 * ق-496, ق-497, ق-498 — the platform's directories and what is asked before an act.
 *
 *   1. The merchants' and the stores' lists search the whole platform: a row past the first page is
 *      found, by an Arabic or a Kurdish keyboard, by email, by phone as he types it; the search
 *      pages by the same cursor without repeating a row; words of nothing but spaces are the whole
 *      list, and a merchant's row says where his request stands.
 *   2. «targets» gives the store's link and the merchant's email an act needs, ten at most, and
 *      asks for a word.
 *   3. «reach» counts the active, approved merchants of a segment — the ones an announcement
 *      reaches — and refuses a plan or a governorate it does not know.
 *   4. A refused registration is listed apart, goes back to the queue once, and opens nothing until
 *      it is accepted; each step is one row of the platform's log. Refusing asks for the reason
 *      (ق-510): it is mailed to the merchant, listed beside him and kept in the log; accepting is
 *      mailed too.
 *   5. «ما ينتظر قرارك» counts every queue, and each line opens its own page.
 *   6. No session and a merchant are turned away; a member of the platform's team reads what his own
 *      job needs, and no more.
 *   7. The platform's log keeps the plan by its name.
 *
 * Run: pnpm platform-directory:test
 */
import assert from "node:assert/strict";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_PUBLIC_BASE_URL = "https://codiq.example";
const testId = `pdr${Date.now().toString(36)}`;
const { startTestApi } = await import("./helpers/json-app.mjs");
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "platform-directory-test-secret-not-for-production"
);
const { createTypedSession } = await import("../src/auth/identity.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const MINUTE = 60_000;
const digits = String(Date.now()).slice(-7);

/** One merchant with a store, made `minutesAgo`; the newest are the first page. */
const merchantMade = (tag, minutesAgo, data = {}, store = {}) =>
  prisma.merchant.create({
    data: {
      email: `${testId}.${tag}@codiq.test`,
      passwordHash: "unused",
      businessName: `تاجر ${testId} ${tag}`,
      createdAt: new Date(Date.now() - minutesAgo * MINUTE),
      ...data,
      stores: {
        create: {
          slug: `${testId}-${tag}`,
          defaultSubdomain: `${testId}-${tag}`,
          name: `متجر ${testId} ${tag}`,
          createdAt: new Date(Date.now() - minutesAgo * MINUTE),
          ...store,
        },
      },
    },
    include: { stores: true },
  });

try {
  const token = await platformOwnerToken(request, testId);
  const get = async (path) => {
    const reply = await request(path, { token });
    assert.equal(reply.status, 200, `${path}: ${JSON.stringify(reply.payload)}`);
    return reply.payload;
  };
  const names = (rows) => rows.map((row) => row.businessName ?? row.name);

  // 1. The whole platform, not the page on the screen.
  const far = await merchantMade(
    "far",
    500,
    {
      businessName: `کتێب هێمن ${testId}`,
      ownerName: `ڕێبین ${testId}`,
      phoneNormalized: `+96477${digits}5`,
    },
    { name: `عطور إيلاف ${testId}`, governorateKey: "Baghdad" }
  );
  for (let i = 0; i < 6; i += 1) await merchantMade(`n${i}`, i + 1);
  const first = await get("/platform/merchants?limit=3");
  assert.equal(names(first.merchants).includes(far.businessName), false, "past the first page");
  const q = encodeURIComponent;
  for (const words of [`كتيب هيمن ${testId}`, `ڕيبين ${testId}`, far.email, `077${digits}5`]) {
    const found = await get(`/platform/merchants?q=${q(words)}`);
    assert.deepEqual(names(found.merchants), [far.businessName], words);
  }
  for (const words of [`عطور ايلاف ${testId}`, `${testId}-far`, `كتيب هيمن ${testId}`]) {
    const found = await get(`/platform/stores?q=${q(words)}`);
    assert.deepEqual(names(found.stores), [far.stores[0].name], words);
  }
  assert.deepEqual((await get(`/platform/merchants?q=${q("%")}`)).merchants, [], "a % is a letter");
  assert.equal((await get("/platform/merchants?limit=3&q=%20")).merchants.length, 3);
  for (const list of ["merchants", "stores"]) {
    const seen = [];
    let cursor = "";
    do {
      const page = await get(
        `/platform/${list}?limit=3&q=${testId}${cursor && `&cursor=${q(cursor)}`}`
      );
      seen.push(...page[list].map((row) => row.id));
      cursor = page.nextCursor ?? "";
    } while (cursor);
    assert.equal(seen.length, 7, `${list}: every one that matches`);
    assert.equal(new Set(seen).size, 7, `${list}: none twice`);
  }

  // 2. Whom an act is for.
  assert.deepEqual((await get(`/platform/targets?kind=store&q=${q(`ايلاف ${testId}`)}`)).targets, [
    { value: `${testId}-far`, name: far.stores[0].name, detail: far.businessName },
  ]);
  assert.deepEqual(
    (await get(`/platform/targets?kind=merchant&q=${q(`كتيب هيمن ${testId}`)}`)).targets,
    [{ value: far.email, name: far.businessName, detail: far.email }]
  );
  assert.equal((await request("/platform/targets?kind=store&q=%20", { token })).status, 422);

  // 3. How many it reaches.
  const reach = async (query = "") => (await get(`/platform/reach${query}`)).reach.merchants;
  const all = await reach();
  const inBaghdad = await reach("?governorate=Baghdad");
  await merchantMade("off", 9, { isActive: false }, { governorateKey: "Baghdad" });
  const refused = await merchantMade(
    "refused",
    10,
    { approvalStatus: "rejected", isActive: false },
    { governorateKey: "Baghdad", isActive: false }
  );
  assert.deepEqual([await reach(), await reach("?governorate=Baghdad")], [all, inBaghdad]);
  await merchantMade("one-more", 11, {}, { governorateKey: "Baghdad" });
  assert.deepEqual([await reach(), await reach("?governorate=Baghdad")], [all + 1, inBaghdad + 1]);
  assert.equal((await request("/platform/reach?governorate=nowhere", { token })).status, 422);
  assert.equal((await request("/platform/reach?plan=no-such-plan", { token })).status, 422);

  // 4. A refusal taken back.
  const asked = (status) =>
    get(`/platform/merchants/registration-requests?limit=100${status ? `&status=${status}` : ""}`);
  const listed = async (status) =>
    (await asked(status)).requests.some((row) => row.id === refused.id);
  const decide = (action, reason) =>
    request(`/platform/merchants/${refused.id}/approval`, {
      method: "POST",
      token,
      body: { action, reason },
    });
  const state = async () => {
    const row = await prisma.merchant.findUniqueOrThrow({
      where: { id: refused.id },
      include: { stores: true },
    });
    return [row.approvalStatus, row.isActive, row.stores[0].isActive];
  };
  assert.deepEqual([await listed(), await listed("rejected")], [false, true]);
  assert.equal((await decide("approve")).status, 409, "a refusal is taken back first");
  assert.equal((await decide("reopen")).status, 200);
  assert.deepEqual(await state(), ["pending", false, false], "back in the queue, still closed");
  assert.deepEqual([await listed(), await listed("rejected")], [true, false]);
  assert.equal((await decide("reopen")).status, 409, "once");

  // ق-510: a refusal says why, to the merchant and to whoever opens the list after it.
  const why = "الصور ليست لمنتجات تبيعها";
  for (const reason of [undefined, "  ", "لا"])
    assert.equal((await decide("reject", reason)).status, 422, "a refusal without its reason");
  assert.equal((await decide("reject", why)).status, 200);
  assert.deepEqual(await state(), ["rejected", false, false]);
  const refusedRow = (await asked("rejected")).requests.find((entry) => entry.id === refused.id);
  assert.equal(refusedRow.refusedFor, why);
  const mails = async () =>
    (
      await prisma.notificationOutbox.findMany({
        where: { recipient: refused.email },
        orderBy: { createdAt: "asc" },
      })
    ).map((mail) => renderMessage(mail));
  const [no] = await mails();
  assert.match(no.subject, /لم يُقبل طلب متجرك/);
  assert.ok(no.body.includes(why) && no.body.includes(refused.businessName), no.body);
  assert.equal((await decide("reopen")).status, 200);
  assert.equal((await mails()).length, 1, "back in the queue says nothing to him yet");
  const row = (await get(`/platform/merchants?q=${q(refused.email)}`)).merchants[0];
  assert.deepEqual([row.approvalStatus, row.isActive], ["pending", false]);

  // 5. Everything that waits, each with its page.
  const awaiting = async () => (await get("/platform/overview")).overview.awaiting;
  const count = (rows, key) => rows.find((entry) => entry.key === key).count;
  const before = await awaiting();
  const store = far.stores[0];
  await prisma.store.update({
    where: { id: store.id },
    data: { marketStatus: "pending", marketStatusAt: new Date() },
  });
  await prisma.marketContactMessage.create({
    data: {
      kind: "question",
      name: "زائر",
      phone: "+9647700000000",
      body: "سؤال عن الطلب في السوق",
    },
  });
  const after = await awaiting();
  assert.equal(new Set(after.map((entry) => entry.key)).size, 13);
  assert.ok(after.every((entry) => entry.href.startsWith("/platform/dashboard/")));
  for (const key of ["market_stores", "contact_messages"])
    assert.equal(count(after, key), count(before, key) + 1, key);
  assert.equal(count(after, "registration_requests") >= 1, true);
  assert.equal((await decide("approve")).status, 200);
  assert.deepEqual(await state(), ["approved", true, true]);
  const yes = (await mails()).at(-1);
  assert.match(yes.subject, /متجرك/);
  assert.match(yes.body, /\/merchant\/login/);
  const decisions = await prisma.platformAuditEvent.findMany({
    where: { entityId: refused.id, action: "registration_decided" },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(
    decisions.map((event) => event.metadata.decision),
    ["pending", "rejected", "pending", "approved"]
  );
  assert.equal(decisions[1].metadata.reason, why, "the log keeps the reason");

  // 6. Who may ask.
  const member = async (roleCode, overrides = []) => {
    const row = await prisma.platformStaff.create({
      data: {
        email: `${testId}.${roleCode}@codiq.test`,
        passwordHash: "unused",
        displayName: "عضو",
        roleCode,
        totpSecret: "unused-in-this-suite",
        totpEnabledAt: new Date(),
        permissionOverrides: {
          create: overrides.map((code) => ({ permissionCode: code, effect: "allow" })),
        },
      },
    });
    return createTypedSession("platform_staff", row.id);
  };
  const clerk = await member("registrations_admin", ["availability.manage"]);
  const accountant = await member("accountant");
  const merchantToken = await createTypedSession("merchant", far.id, far.stores[0].id);
  const status = async (path, token) => (await request(path, { token })).status;
  for (const path of ["/platform/reach", "/platform/targets?kind=store&q=a"]) {
    assert.equal(await status(path), 401, path);
    assert.equal(await status(path, merchantToken), 403, path);
    assert.equal(await status(path, accountant), 200, `${path}: a late return names its store`);
  }
  assert.equal(await status("/platform/services", clerk), 200, "what an override can stop");
  assert.equal(await status("/platform/feature-flags", clerk), 403);
  assert.equal(await status("/platform/services", accountant), 403);

  // 7. The log keeps the plan by its name.
  const { plans } = await get("/platform/plans");
  const given = plans.find((plan) => plan.code === "free");
  const assigned = await request(`/platform/merchants/${far.id}/subscription`, {
    method: "PUT",
    token,
    body: { planCode: given.code, expectedSubscriptionId: null },
  });
  assert.equal(assigned.status, 200, JSON.stringify(assigned.payload));
  const kept = await prisma.platformAuditEvent.findFirstOrThrow({
    where: { entityId: far.id, action: "subscription_assigned" },
  });
  assert.equal(kept.metadata.planName, given.name);
  console.log(JSON.stringify({ suite: "platform-directory", passed: true }));
} finally {
  const ours = { merchant: { email: { startsWith: `${testId}.` } } };
  await prisma.merchantSession.deleteMany({ where: ours });
  await prisma.merchantSubscription.deleteMany({ where: ours });
  await prisma.store.deleteMany({ where: { slug: { startsWith: `${testId}-` } } });
  await prisma.merchant.deleteMany({ where: { email: { startsWith: `${testId}.` } } });
  await prisma.$disconnect();
  server.close();
}
