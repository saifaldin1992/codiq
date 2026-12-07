/**
 * Messaging slice ر-أ — the store and its customer, with the rules assistant, over HTTP.
 *
 *   1. ISOLATION (the owner's rule, §٢-١ of docs/MESSAGING_SPEC.md): every store's
 *      messages are its own. A merchant who owns stores A and A2, reading from A's
 *      inbox, cannot reach a conversation in A2 — nor can A's employee, nor another
 *      merchant, nor another shopper. And an employee without `messages.reply` sees
 *      no inbox at all.
 *   2. The shopper opens a conversation with a store: one per store, the assistant
 *      greets him with buttons.
 *   3. The assistant: «طلباتي» shows only THIS store's orders; «وين طلبي؟», «الغي»
 *      and «خربان» are understood; a question it cannot answer is searched in the
 *      help articles; two misses, or «أريد موظف», hand the conversation to the store.
 *   4. The store answers; unread on each side; reading clears it.
 *   5. The store may start a conversation only with someone who ordered from it.
 *   6. Blocking stops both directions; only the side that blocked lifts it.
 *   7. Deleting hides the text and keeps the trace; a card cannot be forged.
 */
import assert from "node:assert/strict";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { cookieBrowser } from "./helpers/cookie-browser.mjs";
import { seedListedStore } from "./helpers/market-store.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `msg${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);

const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { registerTestShopper, addHomeAddress } = await import("./helpers/market-shopper.mjs");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [{ scope: { startsWith: "market_register" } }, { scope: { startsWith: "message" } }],
  },
});

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};

/** A browser of its own (cookies kept), signed in by a bearer token when one is given. */
function client(bearer) {
  const browser = cookieBrowser(base);
  const auth = bearer ? { authorization: `Bearer ${bearer}` } : {};
  return {
    request: (path, options = {}) =>
      browser.request(path, { ...options, headers: { ...auth, ...(options.headers ?? {}) } }),
  };
}
const codeOf = (result) => [result.status, result.payload?.error?.code];

const created = { stores: [], articles: [] };
try {
  // ── fixtures ─────────────────────────────────────────────────────────────
  async function storeFor(merchantId, label) {
    const { store, product } = await seedListedStore(prisma, { merchantId, testId, label });
    created.stores.push(store.id);
    return { store, product };
  }
  async function merchant(label, n) {
    const email = `${testId}.${label}@codiq.test`;
    const reg = await registerMerchantDirect({
      ownerName: "تاجر",
      businessName: "متجر",
      phone: `+9647${n}${digits}6`.slice(0, 14),
      email,
      password: "MarketMessages!2026",
    });
    assert.equal(reg.status, 201, JSON.stringify(reg.payload));
    const merchantId = reg.payload.account.id;
    const first = await storeFor(merchantId, label);
    const token = (
      await client().request("/auth/merchant/login", {
        method: "POST",
        body: { identifier: email, password: "MarketMessages!2026" },
      })
    ).payload.accessToken;
    return { ...first, merchantId, token, api: client(token) };
  }
  const A = await merchant("a", 5);
  const B = await merchant("b", 8);
  // The same merchant's second store, and a session bound to it.
  const A2 = await storeFor(A.merchantId, "a2");
  const switched = await A.api.request("/merchant/stores/switch", {
    method: "POST",
    body: { storeSlug: A2.store.slug },
  });
  assert.equal(switched.status, 200, JSON.stringify(switched.payload));
  A2.merchantId = A.merchantId;
  A2.api = client(switched.payload.accessToken);
  // A's session again: login binds the first store, but say so rather than trust it.
  const back = await A2.api.request("/merchant/stores/switch", {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  A.api = client(back.payload.accessToken);

  async function employee(m, label, grant) {
    const email = `${testId}.${label}@codiq.test`;
    const made = await m.api.request(`/merchant/stores/${m.store.slug}/team`, {
      method: "POST",
      body: {
        email,
        displayName: "موظف",
        temporaryPassword: `msg-${label}-temp-pass-2026`,
        roleCode: "store_staff",
      },
    });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    if (grant) {
      const granted = await m.api.request(
        `/merchant/stores/${m.store.slug}/team/${made.payload.membership.id}/overrides`,
        {
          method: "PUT",
          body: { overrides: [{ permissionCode: "messages.reply", effect: "allow" }] },
        }
      );
      assert.equal(granted.status, 200, JSON.stringify(granted.payload));
    }
    await prisma.staff.updateMany({
      where: { email },
      data: { passwordSetByProvisionerAt: null },
    });
    const login = await client().request(`/auth/staff/stores/${m.store.slug}/login`, {
      method: "POST",
      body: { email, password: `msg-${label}-temp-pass-2026` },
    });
    assert.ok(login.payload?.accessToken, JSON.stringify(login.payload));
    return client(login.payload.accessToken);
  }
  const staffA = await employee(A, "staffa", true);
  const staffNoCode = await employee(A, "staffn", false);

  async function shopperWithAddress(n) {
    const api = client();
    const phone = `+9647${n}${digits}4`.slice(0, 14);
    const signed = await registerTestShopper(api.request, prisma, phone);
    const address = await addHomeAddress(api.request, prisma, phone);
    return { api, id: signed.shopper.id, address };
  }
  const shopper = await shopperWithAddress(7);
  const stranger = await shopperWithAddress(9);
  let seq = 0;
  async function buy(who, m) {
    await who.api.request("/market/cart/items", {
      method: "POST",
      body: { productId: m.product.id, quantity: 1 },
    });
    const placed = await who.api.request(`/market/checkout/${m.store.slug}`, {
      method: "POST",
      body: { addressId: who.address.id },
      headers: { "idempotency-key": `${testId}-order-${++seq}-idempotency` },
    });
    assert.equal(placed.status, 201, JSON.stringify(placed.payload));
    return placed.payload.order;
  }
  const orderA = await buy(shopper, A);
  const orderA2 = await buy(shopper, A2);

  const sm = (path = "") => `/market/messages${path}`;
  const mm = (m, path = "") => `/merchant/stores/${m.store.slug}/messages${path}`;

  // ── 2. opening ───────────────────────────────────────────────────────────
  const opened = await shopper.api.request(sm(), {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.payload));
  const convA = opened.payload.conversation.id;
  const greeting = opened.payload.messages.at(-1);
  assert.equal(greeting.authorKind, "assistant");
  assert.equal(greeting.card?.type, "quick_replies", "the assistant greets with buttons");
  assert.deepEqual(
    greeting.card.options.map((option) => option.action),
    ["orders", "cancel", "problem", "delivery", "human"]
  );
  const again = await shopper.api.request(sm(), {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  assert.deepEqual([again.status, again.payload.conversation.id], [200, convA], "one per store");
  const openedA2 = await shopper.api.request(sm(), {
    method: "POST",
    body: { storeSlug: A2.store.slug },
  });
  const convA2 = openedA2.payload.conversation.id;
  assert.notEqual(convA2, convA, "the same merchant's two stores: two conversations");
  assert.deepEqual(
    codeOf(await shopper.api.request(sm(), { method: "POST", body: { storeSlug: "no-such" } })),
    [404, "STORE_NOT_FOUND"]
  );
  summary.opening = true;

  // ── 1. isolation ─────────────────────────────────────────────────────────
  const inboxA = (await A.api.request(mm(A))).payload.conversations.map((c) => c.id);
  assert.deepEqual(inboxA, [convA], "A's inbox holds A's conversation only");
  const inboxA2 = (await A2.api.request(mm(A2))).payload.conversations.map((c) => c.id);
  assert.deepEqual(inboxA2, [convA2], "A2's inbox holds A2's conversation only");
  // Through A's inbox, A2's conversation does not exist.
  assert.deepEqual(codeOf(await A.api.request(mm(A, `/${convA2}`))), [
    404,
    "CONVERSATION_NOT_FOUND",
  ]);
  assert.deepEqual(
    codeOf(await A.api.request(mm(A, `/${convA2}`), { method: "POST", body: { body: "مرحبا" } })),
    [404, "CONVERSATION_NOT_FOUND"]
  );
  // …and A's session cannot open A2's inbox at all.
  assert.deepEqual(codeOf(await A.api.request(mm(A2))), [403, "STORE_BOUNDARY_DENIED"]);
  assert.deepEqual(
    codeOf(await staffA.request(mm(A, `/${convA2}`))),
    [404, "CONVERSATION_NOT_FOUND"],
    "A's employee cannot reach A2"
  );
  assert.deepEqual(
    (await staffA.request(mm(A))).payload.conversations.map((c) => c.id),
    [convA],
    "A's employee with messages.reply reads A's inbox"
  );
  assert.deepEqual(codeOf(await staffNoCode.request(mm(A))), [403, "STAFF_PERMISSION_DENIED"]);
  assert.deepEqual(codeOf(await B.api.request(mm(B, `/${convA}`))), [
    404,
    "CONVERSATION_NOT_FOUND",
  ]);
  assert.deepEqual(codeOf(await B.api.request(mm(A))), [403, "STORE_BOUNDARY_DENIED"]);
  assert.deepEqual(
    codeOf(await stranger.api.request(sm(`/${convA}`))),
    [404, "CONVERSATION_NOT_FOUND"],
    "another shopper cannot read it"
  );
  assert.deepEqual((await stranger.api.request(sm())).payload.conversations, []);
  assert.equal((await client().request(sm())).status, 401);
  summary.isolation = true;

  // ── 3. the assistant ─────────────────────────────────────────────────────
  const say = async (input) => {
    const sent = await shopper.api.request(sm(`/${convA}`), { method: "POST", body: input });
    assert.equal(sent.status, 201, JSON.stringify(sent.payload));
    return sent.payload.messages;
  };
  const cardsOf = (messages) => messages.filter((m) => m.card).map((m) => m.card);
  const ordersReply = cardsOf(await say({ action: "orders" }));
  const orderCards = ordersReply.filter((card) => card.type === "order");
  assert.deepEqual(
    orderCards.map((card) => card.orderId),
    [orderA.id],
    "«طلباتي» in A shows A's order — never the order in A2"
  );
  assert.equal(orderCards[0].statusLabel.length > 0, true);
  assert.equal(orderCards[0].link, `/market/orders/${orderA.id}`);
  const whereIs = cardsOf(await say({ body: "وين طلبي؟" }));
  assert.equal(whereIs.find((card) => card.type === "order")?.orderId, orderA.id);
  const cancel = await say({ body: "اريد الغي الطلب" });
  assert.equal(cardsOf(cancel).find((card) => card.type === "order")?.canCancel, true);
  assert.match(cancel.at(-1).body + cancel[1]?.body, /إلغاء|تلغي/);
  const broken = cardsOf(await say({ body: "الغرض وصل خربان" }));
  assert.equal(broken.find((card) => card.type === "ticket")?.orderId, orderA.id);
  const fee = await say({ action: "delivery" });
  assert.match(fee.at(-1).body, /3[,٬]?000|٣٬?٠٠٠/, "Baghdad's fee from this store");
  // A help article answers a free question.
  const section = await prisma.helpSection.create({
    data: { slug: `${testId}-s`, title: "الدفع", position: 99 },
  });
  created.articles.push(section.id);
  const article = await prisma.helpArticle.create({
    data: {
      sectionId: section.id,
      question: `هل تقبلون زين كاش ${testId}`,
      answer: "نعم.",
      isPublished: true,
      position: 1,
    },
  });
  const articles = cardsOf(await say({ body: `زين كاش ${testId}` }));
  assert.equal(articles.find((card) => card.type === "articles")?.items[0].id, article.id);
  // Two misses hand it over.
  const miss1 = await say({ body: "قزحبلوط" });
  assert.equal(miss1.at(-1).authorKind, "assistant");
  const before = (await A.api.request(mm(A, `/${convA}`))).payload.conversation.status;
  assert.equal(before, "open");
  const miss2 = await say({ body: "قزحبلوط ثاني" });
  assert.match(miss2.at(-1).body, /المتجر/);
  const handed = (await A.api.request(mm(A))).payload.conversations[0];
  assert.deepEqual([handed.status, handed.unread], ["waiting_store", true]);
  // Handed over: the assistant is quiet now.
  const quiet = await say({ body: "ألو؟" });
  assert.deepEqual(
    quiet.map((m) => m.authorKind),
    ["shopper"]
  );
  summary.assistant = true;

  // ── 4. the store answers ─────────────────────────────────────────────────
  const reply = await staffA.request(mm(A, `/${convA}`), {
    method: "POST",
    body: { body: "أهلاً، طلبك يجهَّز الآن." },
  });
  assert.equal(reply.status, 201, JSON.stringify(reply.payload));
  assert.equal(reply.payload.messages[0].authorKind, "staff");
  const shopperList = (await shopper.api.request(sm())).payload;
  const rowA = shopperList.conversations.find((c) => c.id === convA);
  assert.deepEqual(
    [rowA.status, rowA.unread, shopperList.unreadCount],
    ["waiting_customer", true, 1]
  );
  assert.equal(rowA.store.slug, A.store.slug);
  const read = (await shopper.api.request(sm(`/${convA}`))).payload;
  assert.equal(read.messages.at(-1).body, "أهلاً، طلبك يجهَّز الآن.");
  assert.equal(
    (await shopper.api.request(sm())).payload.conversations.find((c) => c.id === convA).unread,
    false
  );
  // Polling: only what came after a message.
  const tail = (await shopper.api.request(sm(`/${convA}?after=${read.messages.at(-2).id}`)))
    .payload;
  assert.deepEqual(
    tail.messages.map((m) => m.id),
    [read.messages.at(-1).id]
  );
  // The store sees the customer's name — not his phone or address.
  const storeView = (await A.api.request(mm(A, `/${convA}`))).payload.conversation;
  assert.equal(typeof storeView.customer.name, "string");
  assert.equal(JSON.stringify(storeView).includes(shopper.address.phone ?? "+964"), false);
  summary.reply = true;

  // ── 5. the store starts one only with its own customer ───────────────────
  assert.deepEqual(
    codeOf(
      await B.api.request(mm(B), { method: "POST", body: { orderId: orderA.id, body: "مرحبا" } })
    ),
    [404, "ORDER_NOT_FOUND"],
    "B cannot start a conversation about A's order"
  );
  const startedA2 = await A2.api.request(mm(A2), {
    method: "POST",
    body: { orderId: orderA2.id, body: "طلبك جاهز للاستلام" },
  });
  assert.deepEqual([startedA2.status, startedA2.payload.conversation.id], [200, convA2]);
  const freshOrder = await buy(stranger, B);
  const startedB = await B.api.request(mm(B), {
    method: "POST",
    body: { orderId: freshOrder.id, body: "شكراً لطلبك" },
  });
  assert.equal(startedB.status, 201, JSON.stringify(startedB.payload));
  assert.equal(startedB.payload.conversation.status, "waiting_customer");
  assert.equal(
    startedB.payload.conversation.assistantActive,
    false,
    "no assistant when the store begins"
  );
  const strangerInbox = (await stranger.api.request(sm())).payload;
  assert.deepEqual([strangerInbox.conversations.length, strangerInbox.unreadCount], [1, 1]);
  summary.storeStarts = true;

  // ── 6. blocking ──────────────────────────────────────────────────────────
  assert.equal((await shopper.api.request(sm(`/${convA}/block`), { method: "POST" })).status, 200);
  assert.deepEqual(
    codeOf(await A.api.request(mm(A, `/${convA}`), { method: "POST", body: { body: "مرحبا" } })),
    [403, "CONVERSATION_BLOCKED"]
  );
  assert.deepEqual(
    codeOf(await shopper.api.request(sm(`/${convA}`), { method: "POST", body: { body: "هلا" } })),
    [403, "CONVERSATION_BLOCKED"]
  );
  assert.deepEqual(
    codeOf(await A.api.request(mm(A, `/${convA}/block`), { method: "DELETE" })),
    [403, "BLOCK_NOT_YOURS"],
    "only the side that blocked lifts it"
  );
  assert.equal(
    (await shopper.api.request(sm(`/${convA}/block`), { method: "DELETE" })).status,
    200
  );
  assert.equal(
    (await A.api.request(mm(A, `/${convA}`), { method: "POST", body: { body: "شكراً لك" } })).status,
    201
  );
  summary.blocking = true;

  // ── 7. deleting, and forged cards ────────────────────────────────────────
  const mine = (await say({ body: "رسالة سأحذفها" })).at(0);
  assert.equal(
    (await shopper.api.request(sm(`/${convA}/messages/${mine.id}`), { method: "DELETE" })).status,
    200
  );
  const afterDelete = (await A.api.request(mm(A, `/${convA}`))).payload.messages.find(
    (m) => m.id === mine.id
  );
  assert.deepEqual([afterDelete.body, afterDelete.deleted], ["", true], "hidden, the trace kept");
  const storeMsg = reply.payload.messages[0].id;
  assert.deepEqual(
    codeOf(await shopper.api.request(sm(`/${convA}/messages/${storeMsg}`), { method: "DELETE" })),
    [404, "MESSAGE_NOT_FOUND"],
    "the shopper deletes only his own"
  );
  const forged = await shopper.api.request(sm(`/${convA}`), {
    method: "POST",
    body: { body: "x", card: { type: "order", orderId: orderA2.id } },
  });
  assert.equal(forged.status, 422, "a card is the server's, never the user's");
  summary.deleting = true;

  // ── 8. a long conversation is paged; polling brings only what is new ──────
  const later = Date.now() + 60_000;
  await prisma.conversationMessage.createMany({
    data: Array.from({ length: 105 }, (_, i) => ({
      conversationId: convA,
      authorKind: "shopper",
      authorId: shopper.id,
      body: `سطر ${i + 1}`,
      createdAt: new Date(later + i * 1000),
    })),
  });
  const first = (await A.api.request(mm(A, `/${convA}`))).payload;
  assert.deepEqual(
    [first.messages.length, first.messages.at(-1).body, Boolean(first.nextCursor)],
    [100, "سطر 105", true],
    "the newest hundred, oldest to newest, and a cursor for the rest"
  );
  const older = (
    await A.api.request(mm(A, `/${convA}?cursor=${encodeURIComponent(first.nextCursor)}`))
  ).payload;
  assert.equal(older.messages.at(-1).body, "سطر 5", "the page before ends where the first began");
  assert.ok(
    new Date(older.messages.at(-1).createdAt) < new Date(first.messages[0].createdAt),
    "no message twice"
  );
  assert.deepEqual(
    codeOf(await A.api.request(mm(A, `/${convA}?after=${convA2}`))),
    [404, "MESSAGE_NOT_FOUND"],
    "polling from a message of another conversation"
  );
  summary.paging = true;

  console.log(JSON.stringify({ suite: "market-messages", ok: true, summary }, null, 2));
} finally {
  await prisma.helpSection.deleteMany({ where: { id: { in: created.articles } } }).catch(() => 0);
  await prisma.store
    .updateMany({
      where: { id: { in: created.stores } },
      data: { marketStatus: "unlisted", marketStatusAt: new Date() },
    })
    .catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
