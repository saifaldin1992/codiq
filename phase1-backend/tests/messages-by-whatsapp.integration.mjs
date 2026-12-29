/**
 * ق-553 — the platform may stop the messaging between buyers and stores, for everyone or for one
 * store. What was written stays to be read; whoever writes is answered with a WhatsApp link to the
 * same party, naming the order between them:
 *
 *   1. off: the messages are as they were;
 *   2. stopped for one store: the market's shopper and the store's own customer keep their threads
 *      and are sent to the store's number; the store is sent to the customer's, of his order with
 *      it; what each typed goes with him, and nothing new is written here;
 *   3. another store is not touched, its merchant's second one too, and none is given another's
 *      order;
 *   4. an employee who sees no orders is not given a customer's number; neither is anyone when the
 *      number's owner said the order is not his; a blocked thread stays blocked; a store that wrote
 *      no number says so;
 *   5. stopped for everyone, and opened again.
 *
 * Run: pnpm messages:by-whatsapp
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { jsonRequest } from "./helpers/json-request.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import { storefrontBuyer } from "./helpers/storefront-buyer.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const testId = `bywa${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { prisma, server, base } = await startTestApi("messages-by-whatsapp-test-secret-only");
const world = await messagingWorld({ prisma, base, testId, digits });
const { A, A2, B, staffA, shopper, stranger, buy, client } = world;
const FLAG = "/platform/feature-flags/messages_by_whatsapp/rules";
const STORE_NUMBER = "+9647712340000";

const write = (api, path, body) => api.request(path, { method: "POST", body });
const inMarket = (path = "") => `/market/messages${path}`;
const inStore = (m, path = "") => `/merchant/stores/${m.store.slug}/messages${path}`;
/** The refusal of a send: whose number the link opens, and what is written in it. */
const sentAway = (answer) => {
  const { code, message, waUrl } = answer.payload?.error ?? {};
  assert.deepEqual([answer.status, code], [409, "MESSAGING_BY_WHATSAPP"], JSON.stringify(answer));
  if (waUrl === null) return { message, to: null };
  const { origin, pathname, searchParams } = new URL(waUrl);
  assert.equal(origin, "https://wa.me");
  return { message, to: `+${pathname.slice(1)}`, text: searchParams.get("text") };
};
const lines = () => prisma.conversationMessage.count();

try {
  const owner = await world.platformOwner();
  await prisma.featureFlagRule.deleteMany({ where: { flag: { code: "messages_by_whatsapp" } } });
  await prisma.store.updateMany({
    where: { id: { in: [A.store.id, A2.store.id, B.store.id] } },
    data: { supportWhatsapp: STORE_NUMBER },
  });
  const first = await buy(shopper, A);
  const orderB = await buy(shopper, B);
  const numberOf = async (id) =>
    (await prisma.storeOrder.findUniqueOrThrow({ where: { id } })).recipientPhone;
  const buyer = storefrontBuyer({
    ...{ request: jsonRequest(base), prisma, base, slug: A.store.slug, testId },
    password: "ByWhatsapp!2026",
  });
  const member = await buyer.shopper(3);
  await buyer.add(member, A.product.id, undefined, 1);
  const own = (await buyer.pay(member)).payload.order;
  const his = client(member.token);
  const ownPath = `/store/${A.store.slug}/account/messages`;

  // 1 ─ off
  const open = async (api, path, body) => {
    const answer = await write(api, path, body);
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
    return answer.payload.conversation.id;
  };
  const withA = await open(shopper.api, inMarket(), { storeSlug: A.store.slug });
  const withB = await open(shopper.api, inMarket(), { storeSlug: B.store.slug });
  const said = await write(shopper.api, inMarket(`/${withA}`), { body: "مرحبا" });
  assert.equal(said.status, 201, "1: as it was");

  // 2 ─ stopped for A
  const { flags } = (await owner.request("/platform/feature-flags")).payload;
  assert.equal(flags.find(({ code }) => code === "messages_by_whatsapp")?.enabledDefault, false);
  const rule = async (body) => {
    const answer = await write(owner, FLAG, body);
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
  };
  const newest = await buy(shopper, A);
  await rule({ scope: "store", enabled: true, storeSlug: A.store.slug });
  const before = await lines();
  const kept = await shopper.api.request(inMarket(`/${withA}`));
  assert.equal(kept.status, 200, "2: what was written stays to be read");
  assert.ok(kept.payload.messages.some(({ body }) => body === "مرحبا"));
  const again = await write(shopper.api, inMarket(), { storeSlug: A.store.slug });
  assert.deepEqual([again.status, again.payload.conversation.id], [200, withA]);
  assert.equal((await A.api.request(inStore(A, `/${withA}`))).status, 200);

  const question = sentAway(await write(shopper.api, inMarket(`/${withA}`), { body: "متى يوصل؟" }));
  assert.equal(question.to, STORE_NUMBER);
  assert.equal(question.text, `مرحباً، بخصوص الطلب رقم ${newest.orderNumber}\nمتى يوصل؟`);
  assert.ok(question.message.includes(STORE_NUMBER), question.message);
  const pressed = sentAway(await write(shopper.api, inMarket(`/${withA}`), { action: "orders" }));
  assert.equal(pressed.text, `مرحباً، بخصوص الطلب رقم ${newest.orderNumber}`);
  const aboutHis = sentAway(await write(his, ownPath, { orderId: own.id }));
  assert.deepEqual(
    [aboutHis.to, aboutHis.text],
    [STORE_NUMBER, `مرحباً، بخصوص الطلب رقم ${own.orderNumber}`]
  );
  const unknown = sentAway(await write(stranger.api, inMarket(), { storeSlug: A.store.slug }));
  assert.equal(unknown.to, STORE_NUMBER, "2: one who has not ordered may ask too");
  assert.ok(unknown.text.includes(A.store.name) && !unknown.text.includes("الطلب رقم"));

  const reply = sentAway(await write(A.api, inStore(A, `/${withA}`), { body: "غداً إن شاء الله" }));
  assert.equal(reply.to, await numberOf(newest.id), "2: to the number of his order");
  for (const part of [newest.orderNumber, A.store.name, "غداً إن شاء الله"])
    assert.ok(reply.text.includes(part), reply.text);
  assert.ok(!reply.message.includes(reply.to), "2: his number is in the link, not in the sentence");
  const start = (api, m, orderId) => write(api, inStore(m), { orderId, body: "طلبك جاهز" });
  const aboutFirst = sentAway(await start(A.api, A, first.id));
  assert.ok(aboutFirst.text.includes(first.orderNumber), "2: about the order he opened");
  assert.equal(sentAway(await start(A.api, A, own.id)).to, await numberOf(own.id));
  assert.equal(await lines(), before, "2: nothing new is written here");

  // 3 ─ the others
  for (const [api, path, body] of [
    [shopper.api, inMarket(`/${withB}`), { body: "هلو" }],
    [B.api, inStore(B, `/${withB}`), { body: "أهلاً" }],
    [shopper.api, inMarket(), { storeSlug: A2.store.slug }],
  ])
    assert.equal((await write(api, path, body)).status, 201, `3: ${path}`);
  assert.equal((await start(A.api, A, orderB.id)).status, 404, "3: another store's order");
  assert.equal((await write(B.api, inStore(B, `/${withA}`), { body: "؟" })).status, 404);
  assert.equal((await write(his, ownPath, { orderId: first.id })).status, 404, "3: another's");

  // 4 ─ whose number is given
  const membership = await prisma.storeStaffMembership.findFirstOrThrow({
    where: { storeId: A.store.id, staff: { email: `${testId}.staffa@codiq.test` } },
  });
  const allowed = [
    { permissionCode: "messages.reply", effect: "allow" },
    { permissionCode: "orders.view", effect: "deny" },
  ];
  const overrides = await A.api.request(
    `/merchant/stores/${A.store.slug}/team/${membership.id}/overrides`,
    { method: "PUT", body: { overrides: allowed } }
  );
  assert.equal(overrides.status, 200, JSON.stringify(overrides.payload));
  assert.equal(sentAway(await write(staffA, inStore(A, `/${withA}`), { body: "أهلاً" })).to, null);
  await prisma.orderPhoneCheck.upsert({
    where: { orderId: newest.id },
    create: {
      ...{ orderId: newest.id, storeId: A.store.id, result: "unconfirmed" },
      disputedAt: new Date(),
    },
    update: { disputedAt: new Date() },
  });
  assert.equal(sentAway(await write(A.api, inStore(A, `/${withA}`), { body: "أهلاً" })).to, null);
  await prisma.store.update({ where: { id: A.store.id }, data: { supportWhatsapp: null } });
  const nowhere = sentAway(await write(shopper.api, inMarket(`/${withA}`), { body: "هلو" }));
  assert.equal(nowhere.to, null, "4: no number, no link");
  const block = await write(shopper.api, inMarket(`/${withA}/block`), {});
  assert.equal(block.status, 200, JSON.stringify(block.payload));
  for (const answer of [
    await write(A.api, inStore(A, `/${withA}`), { body: "أهلاً" }),
    await start(A.api, A, first.id),
  ])
    assert.deepEqual([answer.status, answer.payload.error.code], [403, "CONVERSATION_BLOCKED"]);

  // 5 ─ for everyone, and back
  await rule({ scope: "global", enabled: true });
  assert.equal(
    sentAway(await write(shopper.api, inMarket(`/${withB}`), { body: "هلو" })).to,
    STORE_NUMBER
  );
  await rule({ scope: "global", enabled: false });
  const back = await write(shopper.api, inMarket(`/${withB}`), { body: "رجعنا" });
  assert.equal(back.status, 201, JSON.stringify(back.payload));

  console.log(JSON.stringify({ suite: "messages-by-whatsapp", status: "passed" }));
} finally {
  await prisma.featureFlagRule.deleteMany({ where: { flag: { code: "messages_by_whatsapp" } } });
  await world.unlist();
  await prisma.$disconnect();
  server.close();
}
