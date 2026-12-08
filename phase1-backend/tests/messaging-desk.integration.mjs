/**
 * Messaging slice ر-أ, completed — the store's service desk, modelled on Samsung's (the owner,
 * 2026-12-07: «اجعل مصدر مراجعتك وقراراتك من خدمة العملاء لدى سامسونغ»), over HTTP:
 *
 *   1. CLOSING AND RATING: either side closes; the customer then rates — «was it resolved?» and
 *      a score — once per closing; writing again reopens it, and the assistant takes it first.
 *      The store sees its satisfaction figures; nobody else's.
 *   2. THE USUAL WAIT: measured from the store's own answers, told to the customer on handover.
 *   3. SAVED REPLIES: the store's own, at most fifty; another store cannot touch them.
 *   4. THE STOREFRONT CUSTOMER talks to his store (channel 1 is not only the market), and only
 *      to it: another store, and his store's other branch, cannot see the conversation.
 *   5. UNREAD MAIL: half an hour unread → one mail, never two for the same message; a muted
 *      conversation sends none; the store is mailed about a customer waiting on it.
 */
import assert from "node:assert/strict";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `desk${Date.now().toString(36)}`;
const digits = String(Date.now() + 3).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);

const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { scanUnreadMessages } = await import("../src/modules/messaging/unread-mail.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [
      { scope: { startsWith: "market_register" } },
      { scope: { startsWith: "message" } },
      { scope: { startsWith: "customer_register" } },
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

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { client, A, B, A2, staffNoCode, shopper, stranger } = world;
  const open = async (who, m) => {
    const opened = await who.api.request(sm(), { method: "POST", body: { storeSlug: m.store.slug } });
    assert.ok([200, 201].includes(opened.status), JSON.stringify(opened.payload));
    return opened.payload.conversation.id;
  };

  // ── 1. closing and rating ────────────────────────────────────────────────
  const convA = await open(shopper, A);
  assert.deepEqual(
    codeOf(
      await shopper.api.request(sm(`/${convA}/rating`), {
        method: "POST",
        body: { score: 5, resolved: true },
      })
    ),
    [409, "CONVERSATION_NOT_CLOSED"],
    "nothing to rate before it is closed"
  );
  await shopper.api.request(sm(`/${convA}`), { method: "POST", body: { action: "human" } });
  await A.api.request(mm(A, `/${convA}`), { method: "POST", body: { body: "تمّ، شكراً لك" } });
  const closed = await A.api.request(mm(A, `/${convA}/close`), { method: "POST" });
  assert.equal(closed.status, 200, JSON.stringify(closed.payload));
  assert.equal(closed.payload.conversation.status, "closed");
  const thread = (await shopper.api.request(sm(`/${convA}`))).payload;
  assert.deepEqual(
    [thread.conversation.status, thread.messages.at(-1).card?.type, thread.conversation.rating],
    ["closed", "rating", null],
    "closed by the store: the customer finds a rating card"
  );
  const bad = await shopper.api.request(sm(`/${convA}/rating`), {
    method: "POST",
    body: { score: 6, resolved: true },
  });
  assert.equal(bad.status, 422);
  const rated = await shopper.api.request(sm(`/${convA}/rating`), {
    method: "POST",
    body: { score: 4, resolved: true, comment: "ردّ سريع" },
  });
  assert.equal(rated.status, 201, JSON.stringify(rated.payload));
  assert.deepEqual(rated.payload.conversation.rating, { score: 4, resolved: true });
  assert.deepEqual(
    codeOf(
      await shopper.api.request(sm(`/${convA}/rating`), {
        method: "POST",
        body: { score: 1, resolved: false },
      })
    ),
    [409, "ALREADY_RATED"],
    "one rating per closing"
  );
  assert.deepEqual(
    codeOf(
      await stranger.api.request(sm(`/${convA}/rating`), {
        method: "POST",
        body: { score: 1, resolved: false },
      })
    ),
    [404, "CONVERSATION_NOT_FOUND"],
    "a stranger cannot rate someone else's conversation"
  );
  const service = (await A.api.request(mm(A))).payload.service;
  assert.deepEqual(service.satisfaction, { ratings: 1, average: 4, resolvedShare: 100 });
  const service2 = (await A2.api.request(mm(A2))).payload.service;
  assert.equal(service2.satisfaction.ratings, 0, "A's ratings are not A2's");
  // Writing again opens a new round, and the assistant answers it first.
  const back = await shopper.api.request(sm(`/${convA}`), {
    method: "POST",
    body: { action: "orders" },
  });
  assert.equal(back.payload.messages.at(-1).authorKind, "assistant");
  const reopened = (await shopper.api.request(sm(`/${convA}`))).payload.conversation;
  assert.deepEqual(
    [reopened.status, reopened.assistantActive, reopened.closedAt, reopened.rating],
    ["open", true, null, null]
  );
  // The customer may close it himself, and rate this second round.
  await shopper.api.request(sm(`/${convA}/close`), { method: "POST" });
  const second = await shopper.api.request(sm(`/${convA}/rating`), {
    method: "POST",
    body: { score: 2, resolved: false },
  });
  assert.equal(second.status, 201, "a second closing is rated again");
  assert.equal((await A.api.request(mm(A))).payload.service.satisfaction.ratings, 2);
  summary.closingAndRating = true;

  // ── 2. the usual wait, measured ─────────────────────────────────────────
  const convB = await open(stranger, B);
  assert.equal(
    (await stranger.api.request(sm(`/${convB}`))).payload.conversation.typicalReply,
    null,
    "nothing measured yet: nothing promised"
  );
  const t0 = Date.now() - 3 * 3600_000;
  await prisma.conversationMessage.createMany({
    data: [0, 1, 2].flatMap((i) => [
      {
        conversationId: convB,
        authorKind: "shopper",
        authorId: stranger.id,
        body: `سؤال ${i}`,
        createdAt: new Date(t0 + i * 1800_000),
      },
      {
        conversationId: convB,
        authorKind: "merchant",
        authorId: B.merchantId,
        body: `جواب ${i}`,
        createdAt: new Date(t0 + i * 1800_000 + 5 * 60_000),
      },
    ]),
  });
  assert.equal(
    (await stranger.api.request(sm(`/${convB}`))).payload.conversation.typicalReply,
    "خلال دقائق"
  );
  assert.equal((await B.api.request(mm(B))).payload.service.typicalReplyMinutes, 5);
  const handed = await stranger.api.request(sm(`/${convB}`), {
    method: "POST",
    body: { action: "human" },
  });
  assert.match(handed.payload.messages.at(-1).body, /يردّ هذا المتجر عادةً خلال دقائق/);
  summary.usualWait = true;

  // ── 3. saved replies ────────────────────────────────────────────────────
  const sr = (m, path = "") => `/merchant/stores/${m.store.slug}/saved-replies${path}`;
  const made = await A.api.request(sr(A), {
    method: "POST",
    body: { title: "وقت التوصيل", body: "يصل الطلب خلال يومين داخل بغداد." },
  });
  assert.equal(made.status, 201, JSON.stringify(made.payload));
  const replyId = made.payload.reply.id;
  const listed = (await A.api.request(sr(A))).payload;
  assert.deepEqual(
    [listed.storeSlug, listed.replies.map((r) => r.id), listed.nextCursor],
    [A.store.slug, [replyId], null]
  );
  assert.deepEqual((await A2.api.request(sr(A2))).payload.replies, [], "A2 has its own");
  assert.deepEqual(
    codeOf(await B.api.request(sr(B, `/${replyId}`), { method: "PATCH", body: { title: "x" } })),
    [404, "SAVED_REPLY_NOT_FOUND"],
    "another store cannot reach it"
  );
  assert.deepEqual(codeOf(await staffNoCode.request(sr(A))), [403, "STAFF_PERMISSION_DENIED"]);
  const patched = await A.api.request(sr(A, `/${replyId}`), {
    method: "PATCH",
    body: { title: "التوصيل" },
  });
  assert.equal(patched.payload.reply.title, "التوصيل");
  await prisma.storeSavedReply.createMany({
    data: Array.from({ length: 49 }, (_, i) => ({
      storeId: A.store.id,
      title: `ردّ ${i}`,
      body: "نصّ",
    })),
  });
  assert.deepEqual(
    codeOf(await A.api.request(sr(A), { method: "POST", body: { title: "زائد", body: "نصّ" } })),
    [409, "SAVED_REPLIES_FULL"]
  );
  assert.equal((await A.api.request(sr(A, `/${replyId}`), { method: "DELETE" })).status, 200);
  summary.savedReplies = true;

  // ── 4. the storefront customer ──────────────────────────────────────────
  const customer = client();
  const cm = (m, path = "") => `/store/${m.store.slug}/account/messages${path}`;
  const registered = await customer.request(`/store/${A.store.slug}/account/register`, {
    method: "POST",
    body: {
      phone: `+9647${String(Date.now()).slice(-9)}`,
      email: `${testId}.customer@codiq.test`,
      password: "DeskCustomerPass2026!",
      fullName: "زبون الواجهة",
    },
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.payload));
  const opened = await customer.request(cm(A), { method: "POST", body: {} });
  assert.equal(opened.status, 201, JSON.stringify(opened.payload));
  const convC = opened.payload.conversation.id;
  assert.equal(opened.payload.messages.at(-1).card?.type, "quick_replies");
  const mine = await customer.request(cm(A, `/${convC}`), {
    method: "POST",
    body: { action: "orders" },
  });
  assert.match(mine.payload.messages.at(-1).body, /لا طلبات لك/);
  await customer.request(cm(A, `/${convC}`), { method: "POST", body: { action: "human" } });
  const inStore = (await A.api.request(mm(A))).payload.conversations.find((c) => c.id === convC);
  assert.deepEqual(
    [inStore.customer.name, inStore.customer.channel],
    ["زبون الواجهة", "storefront"]
  );
  assert.deepEqual(codeOf(await A2.api.request(mm(A2, `/${convC}`))), [
    404,
    "CONVERSATION_NOT_FOUND",
  ]);
  assert.deepEqual(codeOf(await B.api.request(mm(B, `/${convC}`))), [
    404,
    "CONVERSATION_NOT_FOUND",
  ]);
  assert.deepEqual(
    codeOf(await shopper.api.request(sm(`/${convC}`))),
    [404, "CONVERSATION_NOT_FOUND"],
    "a market shopper cannot read a storefront conversation"
  );
  assert.deepEqual(
    codeOf(await customer.request(cm(B))),
    [401, "CUSTOMER_SESSION_REQUIRED"],
    "his session is for his store only"
  );
  await A.api.request(mm(A, `/${convC}`), { method: "POST", body: { body: "أهلاً بك" } });
  const readBack = (await customer.request(cm(A, `/${convC}`))).payload;
  assert.equal(readBack.messages.at(-1).body, "أهلاً بك");
  assert.equal(readBack.messages.at(-1).mine, false);
  summary.storefrontCustomer = true;

  // ── 5. unread mail ──────────────────────────────────────────────────────
  const convA2 = await open(shopper, A2);
  await A2.api.request(mm(A2, `/${convA2}`), { method: "POST", body: { body: "طلبك جاهز" } });
  const age = async (conversationId, column, partyKind) => {
    await prisma.$executeRawUnsafe(
      `UPDATE conversations SET ${column} = now() - interval '40 minutes' WHERE id = $1::uuid`,
      conversationId
    );
    await prisma.conversationParticipant.updateMany({
      where: { conversationId, partyKind },
      data: { lastReadAt: new Date(Date.now() - 50 * 60_000), notifiedAt: null },
    });
  };
  const mails = (recipient) =>
    prisma.notificationOutbox.findMany({
      where: { eventType: "message.unread", recipient },
      select: { recipientKind: true, payload: true, eventType: true },
    });
  await age(convA2, "store_last_at", "shopper");
  await scanUnreadMessages();
  const toShopper = await mails(shopper.email);
  assert.equal(toShopper.length, 1, "half an hour unread: one mail");
  assert.equal(toShopper[0].payload.path, `/market/messages/${convA2}`);
  const rendered = renderMessage(toShopper[0]);
  assert.match(rendered.subject, /لديك رسالة من/);
  assert.equal(rendered.body.includes("طلبك جاهز"), false, "the text stays in the platform");
  await scanUnreadMessages();
  assert.equal((await mails(shopper.email)).length, 1, "never twice for the same message");
  // Muted: no mail about the next one.
  await shopper.api.request(sm(`/${convA2}/mute`), { method: "PUT", body: { muted: true } });
  assert.equal((await shopper.api.request(sm(`/${convA2}`))).payload.conversation.muted, true);
  await A2.api.request(mm(A2, `/${convA2}`), { method: "POST", body: { body: "هل استلمت؟" } });
  await age(convA2, "store_last_at", "shopper");
  await scanUnreadMessages();
  assert.equal((await mails(shopper.email)).length, 1, "a muted conversation sends nothing");
  // The store is mailed about a customer waiting on it.
  await shopper.api.request(sm(`/${convA2}`), { method: "POST", body: { body: "نعم شكراً" } });
  await age(convA2, "shopper_last_at", "store");
  await scanUnreadMessages();
  const toStore = await mails(A.email);
  assert.equal(toStore.length, 1);
  assert.equal(toStore[0].recipientKind, "merchant");
  assert.match(renderMessage(toStore[0]).subject, /رسالة من زبون/);
  summary.unreadMail = true;

  console.log(JSON.stringify({ suite: "messaging-desk", ok: true, summary }, null, 2));
} finally {
  await world?.unlist();
  server.close();
  await prisma.$disconnect();
}
