/**
 * Messaging slice ر-ب — the platform and its merchants (ق-264), over HTTP:
 *
 *   1. WHO MAY: only the owner and staff holding `merchants.message` / `messages.moderate`; an
 *      accountant, a merchant, a shopper are refused.
 *   2. THE STORE'S CONVERSATION WITH THE PLATFORM: one per store, its owner only. The same
 *      merchant's other store does not see it, another merchant cannot write into it, an
 *      employee cannot open it. The owner hears of an unread word by mail, once.
 *   3. ANNOUNCEMENTS: to everyone or a segment (governorate); fixed recipients, counted reads;
 *      a merchant outside the segment neither sees it nor can mark it.
 *   4. REPORTS: either side reports the OTHER side's message, once; the moderator sees that
 *      message and removes it or dismisses the report — audited.
 *   5. ESCALATION: support opens only an escalated conversation, and every opening, reply and
 *      closing is in the platform audit log; a stranger and another store cannot escalate.
 */
import assert from "node:assert/strict";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `plat${Date.now().toString(36)}`;
const digits = String(Date.now() + 5).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);

const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { createTypedSession } = await import("../src/auth/identity.ts");
const { scanUnreadMessages } = await import("../src/modules/messaging/unread-mail.ts");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [
      { scope: { startsWith: "market_register" } },
      { scope: { startsWith: "message" } },
      { scope: { startsWith: "platform_desk" } },
    ],
  },
});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};
const codeOf = (result) => [result.status, result.payload?.error?.code];
const sm = (path = "") => `/market/messages${path}`;
const mm = (m, path = "") => `/merchant/stores/${m.store.slug}/messages${path}`;
const pt = (m) => `/merchant/stores/${m.store.slug}/platform-thread`;

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { client, A, B, A2, staffA, shopper, stranger } = world;

  const owner = await world.platformOwner();
  /** A staff member already enrolled — sign-in itself is ps1's subject, not this suite's. */
  async function platformStaff(roleCode) {
    const row = await prisma.platformStaff.create({
      data: {
        email: `${testId}.${roleCode}@codiq.test`,
        passwordHash: "unused",
        displayName: roleCode,
        roleCode,
        totpSecret: "unused-in-this-suite",
        totpEnabledAt: new Date(),
      },
    });
    return { id: row.id, api: client(await createTypedSession("platform_staff", row.id)) };
  }
  const moderator = await platformStaff("registrations_admin");
  const accountant = await platformStaff("accountant");
  const audits = (action) =>
    prisma.platformAuditEvent.findMany({ where: { action }, orderBy: { createdAt: "asc" } });

  // ── 1. who may ───────────────────────────────────────────────────────────
  for (const [who, label] of [
    [accountant.api, "an accountant"],
    [A.api, "a merchant"],
    [shopper.api, "a shopper"],
  ]) {
    for (const path of ["/platform/messages/threads", "/platform/messages/reports"]) {
      const refused = await who.request(path);
      assert.ok([401, 403].includes(refused.status), `${label} is refused ${path}`);
    }
  }
  assert.equal((await moderator.api.request("/platform/messages/threads")).status, 200);
  assert.equal((await moderator.api.request("/platform/messages/reports")).status, 200);
  summary.whoMay = true;

  // ── 2. the store's conversation with the platform ───────────────────────
  assert.equal((await A.api.request(pt(A))).payload.thread, null, "nothing until someone writes");
  const opened = await owner.request("/platform/messages/threads", {
    method: "POST",
    body: { storeSlug: A.store.slug, body: "مرحباً، نحتاج صورة الهويّة لتوثيق متجرك." },
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.payload));
  const threadId = opened.payload.thread.id;
  const seen = (await A.api.request(pt(A))).payload;
  assert.deepEqual(
    [seen.storeSlug, seen.thread.status, seen.messages.map((m) => [m.author, m.mine])],
    [A.store.slug, "waiting_store", [["فريق كودك", false]]],
    "the store's owner reads the platform's word, signed by the team, not by a person"
  );
  assert.equal(
    (await A2.api.request(pt(A2))).payload.thread,
    null,
    "the same merchant's other store has no part in it"
  );
  assert.equal((await B.api.request(pt(B))).payload.thread, null, "nor another merchant");
  assert.deepEqual(
    codeOf(await A.api.request(pt(B), { method: "POST", body: { body: "تسلّل" } })),
    [403, "STORE_BOUNDARY_DENIED"],
    "one store's session cannot write into another's conversation"
  );
  assert.ok(
    [401, 403].includes((await staffA.request(pt(A))).status),
    "an employee does not open the owner's conversation with the platform"
  );
  const answered = await A.api.request(pt(A), { method: "POST", body: { body: "أرسلتها الآن." } });
  assert.equal(answered.status, 201, JSON.stringify(answered.payload));
  let desk = (await owner.request("/platform/messages/threads?status=waiting_platform")).payload;
  const row = desk.threads.find((t) => t.id === threadId);
  assert.deepEqual([row?.unread, row?.store.slug], [true, A.store.slug], "waiting on the platform");
  await moderator.api.request(`/platform/messages/threads/${threadId}`);
  desk = (await owner.request("/platform/messages/threads")).payload;
  assert.equal(
    desk.threads.find((t) => t.id === threadId).unread,
    false,
    "one desk: read by one member of the team, read for all"
  );
  const closed = await owner.request(`/platform/messages/threads/${threadId}/close`, {
    method: "POST",
  });
  assert.equal(closed.payload.thread.status, "closed");
  await A.api.request(pt(A), { method: "POST", body: { body: "سؤال آخر" } });
  assert.equal((await A.api.request(pt(A))).payload.thread.status, "waiting_platform", "reopened");
  // Unread by the owner for half an hour → one mail, never two for the same word.
  await owner.request(`/platform/messages/threads/${threadId}`, {
    method: "POST",
    body: { body: "وصلت، شكراً." },
  });
  const past = new Date(Date.now() - 31 * 60 * 1000);
  await prisma.platformThread.update({
    where: { id: threadId },
    data: { platformLastAt: past, storeReadAt: new Date(past.getTime() - 1000) },
  });
  await scanUnreadMessages();
  await scanUnreadMessages();
  const mails = await prisma.notificationOutbox.findMany({
    where: { eventType: "platform_message.unread", recipient: A.email },
  });
  assert.equal(mails.length, 1, "one mail to the store's owner");
  assert.ok(!JSON.stringify(mails[0].payload).includes("وصلت"), "the mail never carries the text");
  summary.platformThread = true;

  // ── 2ب. ق-477: a store's word reaches the owner by mail ──────────────────
  const told = () =>
    prisma.notificationOutbox.findMany({
      where: { eventType: "platform_message.received", recipient: owner.email },
      select: { payload: true },
    });
  const wrote = (body) => A.api.request(pt(A), { method: "POST", body: { body } });
  const first = await told();
  assert.equal(first.length, 1, "at once, and the second word within the hour adds none");
  assert.deepEqual(first[0].payload, {
    storeName: A.store.name,
    planName: "باقة 45", // ق-563
    path: "/platform/dashboard/messages",
  });
  const back = (minutes, fields) =>
    prisma.platformThread.update({
      where: { id: threadId },
      data: Object.fromEntries(
        fields.map((field) => [field, new Date(Date.now() - minutes * 60_000)])
      ),
    });
  await wrote("أين وصل طلبي؟");
  await back(61, ["platformNotifiedAt"]);
  await scanUnreadMessages();
  assert.equal((await told()).length, 1, "half an hour to read it first");
  await back(45, ["platformReadAt"]);
  await back(40, ["storeLastAt"]);
  await scanUnreadMessages();
  await scanUnreadMessages();
  assert.equal((await told()).length, 2, "still unread after the quiet hour: once more");
  await owner.request(`/platform/messages/threads/${threadId}`);
  await back(61, ["platformNotifiedAt"]);
  await scanUnreadMessages();
  assert.equal((await told()).length, 2, "read: nothing to tell");
  await wrote("شكراً");
  const last = await told();
  assert.equal(last.length, 3, "an hour later a new word is told at once");
  assert.ok(!JSON.stringify(last).includes("شكراً"), "the mail never carries the text");
  summary.ownerTold = true;

  // ── 3. announcements ─────────────────────────────────────────────────────
  assert.deepEqual(
    codeOf(
      await owner.request("/platform/messages/broadcasts", {
        method: "POST",
        body: { title: "ت", body: "ن", governorate: "Atlantis" },
      })
    ),
    [422, "UNKNOWN_GOVERNORATE"]
  );
  await prisma.store.updateMany({
    where: { id: { in: [A.store.id, A2.store.id] } },
    data: { governorateKey: "Basra" },
  });
  await prisma.store.update({ where: { id: B.store.id }, data: { governorateKey: "Baghdad" } });
  const sent = await owner.request("/platform/messages/broadcasts", {
    method: "POST",
    body: { title: "صيانة ليلة الجمعة", body: "تتوقّف الطلبات ساعة.", governorate: "Basra" },
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  const notice = sent.payload.broadcast.id;
  const inboxOf = async (m) => (await m.api.request("/merchant/broadcasts")).payload;
  const forA = await inboxOf(A);
  assert.deepEqual(
    forA.broadcasts.filter((b) => b.id === notice).map((b) => b.read),
    [false],
    "A (a store in Basra) has it, once, unread — though he owns two stores there"
  );
  assert.ok(!(await inboxOf(B)).broadcasts.some((b) => b.id === notice), "B is outside it");
  assert.deepEqual(
    codeOf(await B.api.request(`/merchant/broadcasts/${notice}/read`, { method: "POST" })),
    [404, "BROADCAST_NOT_FOUND"],
    "nor can B mark it"
  );
  await A.api.request(`/merchant/broadcasts/${notice}/read`, { method: "POST" });
  await A2.api.request(`/merchant/broadcasts/${notice}/read`, { method: "POST" });
  const listed = (await owner.request("/platform/messages/broadcasts")).payload.broadcasts.find(
    (b) => b.id === notice
  );
  assert.equal(listed.reads, 1, "read by one merchant, counted once");
  assert.ok(listed.recipients >= 1);
  assert.equal(
    (await audits("broadcast_sent")).filter((r) => r.entityId === notice).length,
    1,
    "the announcement is in the audit log"
  );
  summary.broadcasts = true;

  // ── 4. reports ───────────────────────────────────────────────────────────
  const conv = (
    await shopper.api.request(sm(), { method: "POST", body: { storeSlug: A.store.slug } })
  ).payload.conversation.id;
  await shopper.api.request(sm(`/${conv}`), { method: "POST", body: { action: "human" } });
  await shopper.api.request(sm(`/${conv}`), { method: "POST", body: { body: "أين طلبي؟" } });
  const rude = (
    await A.api.request(mm(A, `/${conv}`), { method: "POST", body: { body: "رسالة مسيئة" } })
  ).payload.messages[0].id;
  const mine = (await shopper.api.request(sm(`/${conv}`))).payload.messages.findLast(
    (m) => m.mine
  ).id;
  const report = (who, path, id, body = { reason: "abuse" }) =>
    who.request(`${path}/messages/${id}/report`, { method: "POST", body });
  assert.equal((await report(shopper.api, sm(`/${conv}`), rude)).status, 201);
  assert.deepEqual(codeOf(await report(shopper.api, sm(`/${conv}`), rude)), [
    409,
    "ALREADY_REPORTED",
  ]);
  assert.deepEqual(
    codeOf(await report(shopper.api, sm(`/${conv}`), mine)),
    [422, "REPORT_NOT_ALLOWED"],
    "nobody reports his own message"
  );
  assert.deepEqual(
    codeOf(await report(stranger.api, sm(`/${conv}`), rude)),
    [404, "CONVERSATION_NOT_FOUND"],
    "a stranger cannot reach the conversation to report in it"
  );
  assert.equal((await report(A.api, mm(A, `/${conv}`), mine, { reason: "spam" })).status, 201);
  const queue = (await moderator.api.request("/platform/messages/reports")).payload.reports;
  const filed = queue.find((r) => r.message.body === "رسالة مسيئة");
  assert.deepEqual(
    [filed?.reporterKind, filed?.store.slug, filed?.message.authorKind],
    ["shopper", A.store.slug, "merchant"],
    "the moderator sees the reported message, its store and who reported it"
  );
  const decided = await moderator.api.request(`/platform/messages/reports/${filed.id}/decision`, {
    method: "POST",
    body: { decision: "remove" },
  });
  assert.equal(decided.status, 200, JSON.stringify(decided.payload));
  const after = (await shopper.api.request(sm(`/${conv}`))).payload.messages.find(
    (m) => m.id === rude
  );
  assert.deepEqual([after.deleted, after.body], [true, ""], "removed for both sides");
  assert.deepEqual(
    codeOf(
      await moderator.api.request(`/platform/messages/reports/${filed.id}/decision`, {
        method: "POST",
        body: { decision: "dismiss" },
      })
    ),
    [409, "REPORT_ALREADY_DECIDED"]
  );
  assert.equal(
    (await audits("message_report_decided")).filter((r) => r.entityId === filed.id).length,
    1
  );
  summary.reports = true;

  // ── 5. escalation ────────────────────────────────────────────────────────
  const esc = (id) => `/platform/messages/escalations/${id}`;
  assert.deepEqual(
    codeOf(await moderator.api.request(esc(conv))),
    [404, "CONVERSATION_NOT_FOUND"],
    "support cannot open a conversation nobody escalated"
  );
  assert.deepEqual(
    codeOf(
      await stranger.api.request(sm(`/${conv}/escalate`), {
        method: "POST",
        body: { reason: "x" },
      })
    ),
    [404, "CONVERSATION_NOT_FOUND"]
  );
  assert.deepEqual(
    codeOf(
      await A2.api.request(mm(A2, `/${conv}/escalate`), { method: "POST", body: { reason: "x" } })
    ),
    [404, "CONVERSATION_NOT_FOUND"],
    "the merchant's other store cannot escalate this store's conversation"
  );
  const raised = await shopper.api.request(sm(`/${conv}/escalate`), {
    method: "POST",
    body: { reason: "المتجر لا يردّ على شكواي" },
  });
  assert.equal(raised.status, 200, JSON.stringify(raised.payload));
  assert.ok(raised.payload.conversation.escalation?.at, "both sides see that support was called");
  assert.deepEqual(
    codeOf(
      await shopper.api.request(sm(`/${conv}/escalate`), { method: "POST", body: { reason: "ث" } })
    ),
    [409, "ALREADY_ESCALATED"]
  );
  const waiting = (await moderator.api.request("/platform/messages/escalations")).payload;
  assert.ok(waiting.escalations.some((e) => e.id === conv && e.escalatedBy === "shopper"));
  const before = (await audits("conversation_opened")).length;
  const read = await moderator.api.request(esc(conv));
  assert.equal(read.status, 200, JSON.stringify(read.payload));
  assert.ok(
    read.payload.messages.some((m) => m.body === "أين طلبي؟"),
    "support reads it"
  );
  assert.equal(read.payload.nextCursor, null, "a page, with the cursor to the older ones");
  await owner.request(esc(conv));
  const opens = await audits("conversation_opened");
  assert.equal(opens.length - before, 2, "every opening is a line in the audit log");
  assert.deepEqual(
    opens.slice(-2).map((r) => r.actorKind),
    ["platform_staff", "platform_owner"],
    "…with who opened it"
  );
  const replied = await moderator.api.request(esc(conv), {
    method: "POST",
    body: { body: "نتابع مع المتجر، وسيصلك الردّ اليوم." },
  });
  assert.equal(replied.status, 201, JSON.stringify(replied.payload));
  const shopperSees = (await shopper.api.request(sm(`/${conv}`))).payload.messages;
  assert.ok(
    shopperSees.some((m) => m.authorKind === "support" && !m.mine),
    "the customer reads support's reply as support's"
  );
  const resolved = await moderator.api.request(`${esc(conv)}/resolve`, { method: "POST" });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.payload));
  assert.deepEqual(
    codeOf(await moderator.api.request(esc(conv), { method: "POST", body: { body: "و" } })),
    [409, "ESCALATION_RESOLVED"]
  );
  assert.equal((await audits("conversation_support_replied")).length >= 1, true);
  assert.equal((await audits("conversation_escalation_resolved")).length >= 1, true);
  assert.ok([401, 403].includes((await accountant.api.request(esc(conv))).status));
  summary.escalation = true;

  console.log(JSON.stringify({ suite: "messaging-platform", ok: true, summary }, null, 2));
} finally {
  await world?.unlist();
  server.close();
  await prisma.$disconnect();
}
