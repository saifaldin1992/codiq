/**
 * ق-563 — the order the platform answers its stores in.
 *
 *   1. BY PLAN: «باقة 85» and «المخصصة» together, then «باقة 45», then «المجانية», whenever each
 *      wrote, and every conversation carries its plan's name.
 *   2. WITHIN A PLAN whoever has waited longest is first. A second message does not move a store
 *      back; an answer or an end does, and his next message begins his wait again.
 *   3. PAGES: two at a time they are the same list, none twice and none left out, and a page mark
 *      made by hand is refused.
 *   4. WHAT DOES NOT WAIT comes after what does, the latest first.
 *   5. A move of plan moves the store. The store itself is told neither its place nor its plan.
 *
 * Run: pnpm reply-order:test
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { planMerchants, planNames } from "./helpers/plan-merchants.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `reply${Date.now().toString(36)}`;
const { prisma, server, request } = await startTestApi("reply-order-test-secret-only");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

try {
  const owner = await platformOwnerToken(request, testId);
  const next = planMerchants(request, prisma, { testId, owner });
  const threads = "/platform/messages/threads";
  const ask = (path, method = "GET", body = undefined) =>
    request(`${threads}${path}`, { method, token: owner, body });
  const on = async (plan) => {
    const who = await next();
    await who.moveTo(plan);
    return who;
  };
  const writes = async (who, body = "عندي سؤال") => {
    const sent = await who.on("/platform-thread", "POST", { body });
    assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  };
  const read = async (query = "?status=waiting_platform") => {
    const { status, payload } = await ask(query);
    assert.equal(status, 200, JSON.stringify(payload));
    return payload;
  };
  const slugs = (page) => page.threads.map((thread) => thread.store.slug);
  const order = async (query) => slugs(await read(query));
  const threadOf = async (who) =>
    (await prisma.platformThread.findUniqueOrThrow({ where: { storeId: who.id } })).id;

  // ── 1. by plan, whenever each wrote ────────────────────────────────────────
  const [free, growth, pro] = [await on("free"), await on("growth"), await on("pro")];
  for (const who of [free, growth, pro]) await writes(who);
  assert.deepEqual(await order(), [pro.slug, growth.slug, free.slug]);
  const named = (await read()).threads.map((thread) => thread.planName);
  const names = await planNames(prisma);
  assert.deepEqual(named, [names.pro, names.growth, names.free]);
  const opened = await ask(`/${await threadOf(growth)}`);
  assert.equal(opened.payload.thread.planName, names.growth, "and inside the conversation");
  const mail = await prisma.notificationOutbox.findFirstOrThrow({
    where: {
      eventType: "platform_message.received",
      payload: { path: ["storeName"], equals: opened.payload.thread.store.name },
    },
  });
  assert.ok(renderMessage(mail).body.includes(`(${names.growth})`), "and in the owner's mail");

  // ── 2. within a plan ───────────────────────────────────────────────────────
  const custom = await on("custom");
  await writes(custom);
  assert.deepEqual(await order(), [pro.slug, custom.slug, growth.slug, free.slug]);
  await writes(pro, "وسؤال آخر");
  assert.equal((await order())[0], pro.slug, "a second message does not send him back");
  const answer = await ask(`/${await threadOf(pro)}`, "POST", { body: "وصلت" });
  assert.equal(answer.status, 201, JSON.stringify(answer.payload));
  assert.deepEqual(
    await order(),
    [custom.slug, growth.slug, free.slug],
    "answered: he waits no more"
  );
  await writes(pro, "شكراً، وسؤال ثالث");
  assert.deepEqual(await order(), [custom.slug, pro.slug, growth.slug, free.slug], "a new wait");
  assert.equal((await ask(`/${await threadOf(custom)}/close`, "POST")).status, 200);
  await writes(custom, "بقي شيء");
  assert.deepEqual(await order(), [pro.slug, custom.slug, growth.slug, free.slug], "nor one ended");

  // ── 3. pages ───────────────────────────────────────────────────────────────
  const second = [await on("free"), await on("growth")];
  for (const who of second) await writes(who);
  const [free2, growth2] = second;
  const whole = [pro, custom, growth, growth2, free, free2].map((who) => who.slug);
  assert.deepEqual(await order(), whole);
  const walk = async (status) => {
    const found = [];
    let cursor = "";
    do {
      const page = await read(`?limit=2${status}&cursor=${cursor}`);
      found.push(...slugs(page));
      cursor = page.nextCursor ?? "";
    } while (cursor);
    return found;
  };
  assert.deepEqual(await walk("&status=waiting_platform"), whole);
  const mark = (c) =>
    Buffer.from(JSON.stringify({ v: 1, k: "platform-desk", c, i: free.id })).toString("base64url");
  for (const wrong of ["2026-12-01T00:00:00.000Z", "1", "1 x", `${"9".repeat(12)} 1`]) {
    const refused = await ask(`?cursor=${mark(wrong)}`);
    assert.deepEqual([refused.status, refused.payload.error?.code], [400, "INVALID_CURSOR"], wrong);
  }

  // ── 4. what does not wait ──────────────────────────────────────────────────
  await ask(`/${await threadOf(pro)}`, "POST", { body: "تم" });
  await ask(`/${await threadOf(free)}`, "POST", { body: "تم" });
  const all = [custom, growth, growth2, free2, free, pro].map((who) => who.slug);
  assert.deepEqual(await order(""), all, "the waiting first, then the latest");
  assert.deepEqual(await walk(""), all);
  assert.deepEqual(await order("?status=waiting_store"), [free.slug, pro.slug]);

  // ── 5. a move of plan ──────────────────────────────────────────────────────
  await free2.moveTo("pro");
  assert.deepEqual(
    await order(),
    [custom, free2, growth, growth2].map((who) => who.slug)
  );
  const his = (await free2.on("/platform-thread")).payload.thread;
  assert.deepEqual(
    Object.keys(his).filter((key) => /plan|wait|merchant/i.test(key)),
    [],
    "the store reads its conversation and no more"
  );

  console.log(JSON.stringify({ suite: "reply-order", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
