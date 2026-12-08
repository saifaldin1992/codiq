/**
 * Messaging slice ر-ج — the teams (ق-265), over HTTP:
 *
 *   1. THE STORE'S ROOM: its owner and every member of its staff, whatever his permissions. The
 *      same merchant's other store has its own room and cannot read this one by id; another
 *      merchant and a shopper are refused.
 *   2. ONE-TO-ONE: any two members, one line per pair; a third member cannot read it, nobody
 *      writes to himself or to someone off the team.
 *   3. LEAVING: a removed employee is refused on his next request; what he wrote stays under his
 *      name, marked as gone, and nobody can write to him.
 *   4. THE PLATFORM'S ROOM: its owner and staff, the same rules; a merchant is refused, a
 *      deactivated staff member leaves.
 */
import assert from "node:assert/strict";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `team${Date.now().toString(36)}`;
const digits = String(Date.now() + 7).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);

const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { createTypedSession } = await import("../src/auth/identity.ts");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [{ scope: { startsWith: "market_register" } }, { scope: { startsWith: "team_message" } }],
  },
});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};
const codeOf = (result) => [result.status, result.payload?.error?.code];
const tm = (m, path = "") => `/merchant/stores/${m.store.slug}/team-messages${path}`;
const say = (api, url, body) => api.request(url, { method: "POST", body: { body } });

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { client, A, B, A2, staffA, staffNoCode, shopper } = world;
  const staffRow = (label) =>
    prisma.staff.findFirstOrThrow({ where: { email: `${testId}.${label}@codiq.test` } });
  const sa = await staffRow("staffa");
  const sn = await staffRow("staffn");

  // ── 1. the store's room ──────────────────────────────────────────────────
  const inboxA = (await A.api.request(tm(A))).payload;
  assert.equal(inboxA.storeSlug, A.store.slug);
  assert.deepEqual(
    inboxA.members.map((m) => `${m.kind}:${m.id}`).sort(),
    [`staff:${sa.id}`, `staff:${sn.id}`].sort(),
    "the owner sees his two employees, not himself"
  );
  const room = inboxA.room.id;
  const noCode = await staffNoCode.request(tm(A));
  assert.equal(noCode.status, 200, "an employee without messages.reply is still on the team");
  assert.equal(noCode.payload.room.id, room, "…in the same room");
  assert.equal((await say(staffA, tm(A, `/${room}`), "وصلت شحنة الغد")).status, 201);
  assert.equal((await A.api.request(tm(A))).payload.room.unread, 1, "the owner has one unread");
  const page = (await A.api.request(tm(A, `/${room}`))).payload;
  assert.deepEqual(
    page.messages.map((m) => [m.author, m.mine, m.body]),
    [["موظف", false, "وصلت شحنة الغد"]]
  );
  assert.equal((await A.api.request(tm(A))).payload.room.unread, 0, "reading clears it");
  const roomA2 = (await A2.api.request(tm(A2))).payload.room.id;
  assert.notEqual(roomA2, room, "the merchant's other store has its own room");
  assert.deepEqual(
    codeOf(await A2.api.request(tm(A2, `/${room}`))),
    [404, "TEAM_THREAD_NOT_FOUND"],
    "…and cannot read this one by its id"
  );
  assert.deepEqual(codeOf(await B.api.request(tm(B, `/${room}`))), [404, "TEAM_THREAD_NOT_FOUND"]);
  assert.equal((await B.api.request(tm(A))).status, 403, "another merchant is refused A's door");
  assert.ok([401, 403].includes((await shopper.api.request(tm(A))).status));
  summary.storeRoom = true;

  // ── 2. one-to-one ────────────────────────────────────────────────────────
  const toSa = { kind: "staff", id: sa.id };
  const opened = await A.api.request(tm(A, "/direct"), { method: "POST", body: { to: toSa } });
  assert.equal(opened.status, 200, JSON.stringify(opened.payload));
  const line = opened.payload.thread.id;
  const back = await staffA.request(tm(A, "/direct"), {
    method: "POST",
    body: { to: { kind: "merchant", id: A.merchantId } },
  });
  assert.equal(back.payload.thread.id, line, "one line per pair, from either end");
  assert.equal((await say(A.api, tm(A, `/${line}`), "تعال قبل التاسعة")).status, 201);
  const saInbox = (await staffA.request(tm(A))).payload;
  assert.deepEqual(
    saInbox.directs.map((d) => [d.id, d.with.kind, d.unread, d.with.left]),
    [[line, "merchant", 1, false]]
  );
  assert.deepEqual(
    codeOf(await staffNoCode.request(tm(A, `/${line}`))),
    [404, "TEAM_THREAD_NOT_FOUND"],
    "a third member cannot read a line between two others"
  );
  assert.deepEqual(
    codeOf(
      await A.api.request(tm(A, "/direct"), {
        method: "POST",
        body: { to: { kind: "merchant", id: A.merchantId } },
      })
    ),
    [422, "TEAM_SELF_MESSAGE"]
  );
  assert.deepEqual(
    codeOf(await A2.api.request(tm(A2, "/direct"), { method: "POST", body: { to: toSa } })),
    [404, "TEAM_MEMBER_NOT_FOUND"],
    "store A's employee is nobody on store A2's team"
  );
  summary.direct = true;

  // ── 3. leaving ───────────────────────────────────────────────────────────
  const membership = await prisma.storeStaffMembership.findFirstOrThrow({
    where: { staffId: sa.id, storeId: A.store.id },
  });
  const removed = await A.api.request(`/merchant/stores/${A.store.slug}/team/${membership.id}`, {
    method: "DELETE",
  });
  assert.equal(removed.status, 200, JSON.stringify(removed.payload));
  assert.ok([401, 403].includes((await staffA.request(tm(A))).status), "he is out at once");
  const after = (await A.api.request(tm(A, `/${room}`))).payload.messages;
  assert.equal(after[0].author, "موظف (لم يعد في الفريق)", "his words stay, under his name");
  assert.deepEqual(codeOf(await say(A.api, tm(A, `/${line}`), "هل أنت هنا؟")), [
    409,
    "TEAM_MEMBER_LEFT",
  ]);
  const ownerInbox = (await A.api.request(tm(A))).payload;
  assert.equal(ownerInbox.directs[0].with.left, true, "the line shows he has left");
  assert.equal(
    ownerInbox.members.some((m) => m.id === sa.id),
    false
  );
  summary.leaving = true;

  // ── 4. the platform's room ──────────────────────────────────────────────
  const ownerEmail = `${testId}.owner@codiq.test`;
  await client().request("/auth/platform/register", {
    method: "POST",
    body: { email: ownerEmail, password: "OwnerPass123!Strong", displayName: "المالك" },
  });
  const owner = client(
    (
      await client().request("/auth/platform/login", {
        method: "POST",
        body: { email: ownerEmail, password: "OwnerPass123!Strong" },
      })
    ).payload.accessToken
  );
  const member = await prisma.platformStaff.create({
    data: {
      email: `${testId}.acc@codiq.test`,
      passwordHash: "unused",
      displayName: "محاسب الفريق",
      roleCode: "accountant",
      totpSecret: "unused-in-this-suite",
      totpEnabledAt: new Date(),
    },
  });
  const accountant = client(await createTypedSession("platform_staff", member.id));
  const proom = (await accountant.request("/platform/team-messages")).payload.room.id;
  assert.equal(
    (await say(accountant, `/platform/team-messages/${proom}`, "التسوية جاهزة")).status,
    201
  );
  const ownerRead = (await owner.request(`/platform/team-messages/${proom}`)).payload.messages;
  assert.ok(ownerRead.some((m) => m.author === "محاسب الفريق" && !m.mine));
  assert.ok([401, 403].includes((await A.api.request("/platform/team-messages")).status));
  assert.deepEqual(
    codeOf(await A.api.request(tm(A, `/${proom}`))),
    [404, "TEAM_THREAD_NOT_FOUND"],
    "the platform's room is no store's thread"
  );
  await prisma.platformStaff.update({ where: { id: member.id }, data: { isActive: false } });
  assert.ok([401, 403].includes((await accountant.request("/platform/team-messages")).status));
  summary.platformRoom = true;

  console.log(JSON.stringify({ suite: "messaging-team", ok: true, summary }, null, 2));
} finally {
  await world?.unlist();
  server.close();
  await prisma.$disconnect();
}
