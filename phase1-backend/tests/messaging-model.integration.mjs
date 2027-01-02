/**
 * Messaging ر-د — the model assistant (Claude) on top of the rules assistant (ق-266), over HTTP.
 * A local stand-in answers for the Anthropic API, so the test never leaves the machine.
 *
 *   1. OFF WITHOUT A KEY: no ANTHROPIC_API_KEY, no call — the rules assistant answers as before.
 *   2. ON: a free sentence the keywords miss is understood, and the reply is the SAME card the
 *      button gives. The model is sent the shopper's words and nothing else: no order, no name,
 *      no store data, and it is given no tools — it can only choose one of the six answers.
 *   3. It cannot invent: an answer outside the six, or a failing API, falls back to the rules.
 *   4. Buttons never reach the model; a share of 0 keeps a conversation on the rules.
 *   4ب. THE PLAN: a store whose plan has no «المساعد الذكي» is answered by the rules (ق-558).
 *   5. Every call is measured (tokens, time, outcome); the owner reads the trial's cost and the
 *      ratings of trial conversations beside the rest — staff without messages.moderate cannot.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { messagingWorld } from "./helpers/messaging-world.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `mdl${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);

const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { createTypedSession } = await import("../src/auth/identity.ts");
await prisma.storefrontRateLimit.deleteMany({
  where: {
    OR: [{ scope: { startsWith: "market_register" } }, { scope: { startsWith: "message" } }],
  },
});

// ── the stand-in for the Anthropic API ─────────────────────────────────────
const seen = [];
let reply = { status: 200, route: { action: "unclear", query: "" } };
const fake = createServer((request, response) => {
  let raw = "";
  request.on("data", (chunk) => (raw += chunk));
  request.on("end", () => {
    seen.push({ path: request.url, headers: request.headers, body: JSON.parse(raw || "{}") });
    response.writeHead(reply.status, { "content-type": "application/json" });
    if (reply.status !== 200)
      return response.end(JSON.stringify({ type: "error", error: { type: "api_error" } }));
    response.end(
      JSON.stringify({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "claude-opus-5-5",
        content: [{ type: "text", text: JSON.stringify(reply.route) }],
        stop_reason: "end_turn",
        usage: { input_tokens: 412, output_tokens: 23 },
      })
    );
  });
}).listen(0);
await new Promise((resolve) => fake.once("listening", resolve));
const modelOn = (share = "100") => {
  process.env.ANTHROPIC_API_KEY = "test-key-not-real";
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.CODIQ_ASSISTANT_SHARE = share;
};
const modelOff = () => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.CODIQ_ASSISTANT_SHARE;
};
modelOff();

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const summary = {};

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { client, A, B, shopper, buy } = world;
  const order = await buy(shopper, A);
  const sm = (path = "") => `/market/messages${path}`;
  const open = async (m) =>
    (await shopper.api.request(sm(), { method: "POST", body: { storeSlug: m.store.slug } })).payload
      .conversation.id;
  const say = async (conversation, body) => {
    const sent = await shopper.api.request(sm(`/${conversation}`), { method: "POST", body });
    assert.equal(sent.status, 201, JSON.stringify(sent.payload));
    return sent.payload.messages.filter((message) => message.authorKind === "assistant");
  };
  // No keyword of the rules assistant is in it: not «الغي», not «طلب», not «توصيل».
  const FREE = "ما اريد الغرض بعد، رجعولي فلوسي";

  // ── 1. off without a key ─────────────────────────────────────────────────
  const convA = await open(A);
  const offReply = await say(convA, { body: FREE });
  assert.equal(seen.length, 0, "no key, no call");
  assert.equal(offReply[0].card?.type, "quick_replies", "the rules assistant did not understand");
  summary.offWithoutKey = true;

  // ── 2. on: understood, the same card, only the words sent ────────────────
  modelOn();
  reply = { status: 200, route: { action: "cancel", query: "" } };
  const onReply = await say(convA, { body: FREE });
  const byButton = await say(convA, { action: "cancel" });
  assert.equal(seen.length, 1, "one call for the sentence, none for the button");
  assert.deepEqual(
    onReply.map((m) => [m.kind, m.body, m.card?.type]),
    byButton.map((m) => [m.kind, m.body, m.card?.type]),
    "the model chose; the reply is the rules assistant's own card"
  );
  const sent = seen[0];
  assert.match(sent.path, /\/v1\/messages/);
  assert.equal(sent.body.model, "claude-opus-5-5");
  assert.equal(sent.body.tools, undefined, "no tools: it can only choose an answer");
  assert.equal(sent.body.output_config?.format?.type, "json_schema");
  assert.deepEqual(sent.body.output_config.format.schema.properties.action.enum, [
    "orders",
    "cancel",
    "problem",
    "delivery",
    "human",
    "articles",
    "unclear",
  ]);
  const wire = JSON.stringify(sent.body);
  assert.ok(wire.includes(FREE), "the shopper's words are sent");
  const secrets = [order.id, order.orderNumber, shopper.id, shopper.email, convA, A.store.id];
  assert.ok(secrets.every(Boolean), "every identifier checked is real");
  for (const secret of [...secrets, A.store.name, A.store.slug])
    assert.ok(!wire.includes(String(secret)), `nothing of the shopper's or the store's: ${secret}`);
  summary.onUnderstands = true;

  // ── 3. it cannot invent; a failing API falls back ────────────────────────
  reply = { status: 200, route: { action: "refund_now", query: "" } };
  const invented = await say(convA, { body: "اريد تعويض" });
  assert.equal(invented[0].card?.type, "quick_replies", "an answer outside the six is refused");
  await say(convA, { action: "orders" }); // a button: two misses in a row would hand over
  reply = { status: 500 };
  const failed = await say(convA, { body: "شنو صار بالغرض" });
  assert.ok(failed.length > 0, "the shopper is answered even when the API fails");
  reply = { status: 200, route: { action: "human", query: "" } };
  const handed = await say(convA, { body: "خلي احد يحجي وياي" });
  assert.match(handed[0].body, /حوّلتك إلى المتجر/, "it may hand over, as the rules do");
  summary.cannotInvent = true;

  // ── 4. a share of 0 keeps the conversation on the rules ──────────────────
  modelOn("0");
  const before = seen.length;
  const convB = await open(B);
  await say(convB, { body: FREE });
  assert.equal(seen.length, before, "share 0: no call");
  summary.share = true;

  // ── 4ب. ق-558: a plan without «المساعد الذكي» keeps its shoppers on the rules ──
  modelOn();
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: B.store.id } });
  const free = await prisma.plan.findUniqueOrThrow({ where: { code: "free" } });
  await prisma.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { planId: free.id, endsAt: null },
  });
  const byRules = await say(convB, { body: FREE });
  assert.equal(seen.length, before, "no call for a store on the free plan");
  assert.ok(byRules.length > 0, "and its shopper is answered");
  summary.plan = true;

  // ── 5. measured, and read by the owner only ──────────────────────────────
  const calls = await prisma.assistantModelCall.findMany({
    where: { conversationId: convA },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(
    calls.map((call) => [call.outcome, call.action]),
    [
      ["routed", "cancel"],
      ["rejected", null],
      ["failed", null],
      ["routed", "human"],
    ]
  );
  assert.deepEqual([calls[0].inputTokens, calls[0].outputTokens], [412, 23]);
  const owner = await world.platformOwner();
  const usage = await owner.request("/platform/messages/assistant-usage");
  assert.equal(usage.status, 200, JSON.stringify(usage.payload));
  const mine = usage.payload;
  assert.ok(mine.calls >= 4 && mine.failed >= 1 && mine.inputTokens >= 412 * 3);
  assert.ok(typeof mine.estimatedUsd === "number" && mine.estimatedUsd > 0);
  assert.ok("trial" in mine.ratings && "rest" in mine.ratings);
  const accountant = await prisma.platformStaff.create({
    data: {
      email: `${testId}.acct@codiq.test`,
      displayName: "محاسب",
      roleCode: "accountant",
      passwordHash: "unused",
      totpSecret: "unused-in-this-suite",
      totpEnabledAt: new Date(),
    },
  });
  const acct = client(await createTypedSession("platform_staff", accountant.id));
  assert.equal((await acct.request("/platform/messages/assistant-usage")).status, 403);
  summary.measured = true;

  console.log(JSON.stringify({ suite: "messaging-model", ok: true, summary }, null, 2));
} finally {
  modelOff();
  await world?.unlist();
  server.close();
  fake.close();
  await prisma.$disconnect();
}
