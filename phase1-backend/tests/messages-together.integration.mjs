/**
 * ق-484 — two people writing in one conversation in the same second, over HTTP.
 *
 *   1. The answer to a send brings everything written since the writer's last message, so both
 *      screens hold the same messages in the same order; an unknown `after` answers his own.
 *   2. Turns are written one after the other: while one holds the conversation another waits, and
 *      each message is later than all before it, whatever the clock of the server that wrote it.
 *   3. The store that answers while the assistant is reading has the conversation: the assistant
 *      adds nothing.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startTestApi } from "./helpers/json-app.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";

const testId = `tog${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { prisma, server, base } = await startTestApi(
  "messages-together-secret-at-least-32-characters"
);
const summary = {};

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const { A, shopper } = world;
  const opened = await shopper.api.request("/market/messages", {
    method: "POST",
    body: { storeSlug: A.store.slug },
  });
  assert.equal(opened.status, 201, JSON.stringify(opened.payload));
  const id = opened.payload.conversation.id;

  /** One side's screen: what it holds, sending and asking as the page does. */
  const screen = async (api, url) => {
    const held = (await api.request(url)).payload.messages;
    const add = ({ status, payload }, wanted) => {
      assert.equal(status, wanted, JSON.stringify(payload));
      const known = new Set(held.map((message) => message.id));
      held.push(...payload.messages.filter((message) => !known.has(message.id)));
      return payload.messages;
    };
    return {
      held,
      bodies: () => held.map((message) => message.body),
      send: async (body, after = held.at(-1).id) =>
        add(await api.request(url, { method: "POST", body: { body, after } }), 201),
      ask: async () => add(await api.request(`${url}?after=${held.at(-1).id}`), 200),
    };
  };
  const storeUrl = `/merchant/stores/${A.store.slug}/messages/${id}`;
  const theirs = await screen(shopper.api, `/market/messages/${id}`);
  const ours = await screen(A.api, storeUrl);
  const written = () =>
    prisma.conversationMessage.findMany({
      where: { conversationId: id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

  // ── 1. each sees what the other wrote ──────────────────────────────────────
  await ours.send("أهلاً، معك المتجر.");
  const mine = await theirs.send("هل القياس الكبير متوفّر؟");
  assert.deepEqual(
    mine.map((message) => message.body),
    ["أهلاً، معك المتجر.", "هل القياس الكبير متوفّر؟"],
    "the answer to his send holds what the store wrote meanwhile"
  );
  for (let round = 1; round <= 8; round += 1)
    await Promise.all([theirs.send(`زبون ${round}`), ours.send(`متجر ${round}`)]);
  await Promise.all([theirs.ask(), ours.ask()]);
  const all = await written();
  assert.equal(all.length, 1 + 2 + 16);
  const bodies = all.map((message) => message.body);
  assert.deepEqual(theirs.bodies(), bodies, "the shopper's screen holds every message, in order");
  assert.deepEqual(ours.bodies(), bodies, "and so does the store's");
  const own = await theirs.send("سطر أخير", randomUUID());
  assert.deepEqual(
    own.map((message) => message.body),
    ["سطر أخير"]
  );
  const wrong = await shopper.api.request(`/market/messages/${id}`, {
    method: "POST",
    body: { body: "نص", after: "x" },
  });
  assert.equal(wrong.status, 422, JSON.stringify(wrong.payload));
  summary.bothSeeAll = true;

  // ── 2. one turn at a time, each later than the last ────────────────────────
  /** Holds the conversation as a turn being written does, while `work` starts; then lets go. */
  const whileHeld = (work, change) =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${id}::uuid FOR UPDATE`;
      const before = await tx.conversationMessage.count({ where: { conversationId: id } });
      const started = work();
      await new Promise((resolve) => setTimeout(resolve, 700));
      const during = await prisma.conversationMessage.count({ where: { conversationId: id } });
      assert.equal(during, before, "nothing is written while another turn is");
      if (change) await tx.conversation.update({ where: { id }, data: change });
      return { started };
    });
  const ahead = new Date(Date.now() + 60_000); // a server whose clock runs a minute ahead
  const { started } = await whileHeld(
    () => Promise.all([theirs.send("من الزبون"), ours.send("من المتجر")]),
    { lastMessageAt: ahead }
  );
  await started;
  await Promise.all([theirs.ask(), ours.ask()]);
  const after = await written();
  assert.ok(
    after.slice(-2).every((message) => message.createdAt > ahead),
    "each is later than what was there before it"
  );
  assert.equal(new Set(after.map((message) => Number(message.createdAt))).size, after.length);
  assert.deepEqual(theirs.bodies(), ours.bodies());
  assert.equal(theirs.held.length, after.length);
  summary.oneTurnAtATime = true;

  // ── 3. the store answers while the assistant is reading ────────────────────
  await prisma.conversation.update({
    where: { id },
    data: { assistantActive: true, status: "open" },
  });
  const count = (await written()).length;
  const asked = await whileHeld(() => theirs.send("طلباتي"), {
    assistantActive: false,
    status: "waiting_customer",
  });
  await asked.started;
  const now = await written();
  assert.equal(now.length, count + 1, "only his message: the store has the conversation");
  const row = await prisma.conversation.findUniqueOrThrow({ where: { id } });
  assert.deepEqual([row.assistantActive, row.status], [false, "waiting_store"]);
  await theirs.send("طلباتي مرّة أخرى");
  summary.storeHasIt = true;
  console.log(JSON.stringify({ suite: "messages-together", ok: true, summary }, null, 2));
} finally {
  await world?.unlist();
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
