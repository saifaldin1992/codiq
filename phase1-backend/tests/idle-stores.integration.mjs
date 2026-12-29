/**
 * ق-562 — a store on the free plan that nobody uses.
 *
 *   1. ABANDONED: a mail on the eighty-third day, out of its shoppers' sight on the ninetieth, and
 *      nothing in it is touched. Its merchant signs in, and it is there before his page opens.
 *   2. ONLY ITS EMPLOYEE ENTERS, only the till sells, or only shoppers order: it stays. Each of
 *      them after the mail keeps it too, and an employee brings back one that went.
 *   3. NEVER WITHOUT THE WEEK: found idle for two hundred days, it is told today and goes in seven.
 *   4. THE FREE PLAN ALONE, and its days begin with it. A larger plan brings the store back.
 *   5. A SUSPENSION is lifted by the platform, not by a sign-in.
 *
 * Run: pnpm idle-stores:test
 */
import assert from "node:assert/strict";
import { startTestApi } from "./helpers/json-app.mjs";
import { storeOrderMaker } from "./helpers/merchant-sign-in.mjs";
import { hireInRole } from "./helpers/order-staff.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";
import { planMerchants } from "./helpers/plan-merchants.mjs";
import { standing } from "./helpers/two-stores.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `idle${Date.now().toString(36)}`;
const { prisma, server, base, request } = await startTestApi("idle-stores-test-secret-only");
const { sweepIdleStores } = await import("../src/services/idle-stores/sweep.ts");
const { renderMessage } = await import("../src/notifications/outbox/render.ts");
const { baghdadDay, daysBefore } = await import("../src/services/store-traffic.service.ts");
const inDays = (count) => daysBefore(baghdadDay(), -count);

try {
  const owner = await platformOwnerToken(request, testId);
  const next = planMerchants(request, prisma, { testId, owner });
  /** A merchant on the free plan with one product, who has just signed in. */
  const free = async () => {
    const who = await next();
    await who.moveTo("free");
    await prisma.product.create({
      data: { storeId: who.id, sku: "CUP", name: "كوب", priceIqd: 6000, isActive: true },
    });
    return who;
  };
  /** Days go by over everything of his. */
  const pass = async (who, days) => {
    await prisma.$executeRaw`
      UPDATE stores SET last_entered_at = last_entered_at - make_interval(days => ${days}::int),
             idle_hides_on = idle_hides_on - ${days}::int WHERE id = ${who.id}::uuid`;
    await prisma.$executeRaw`
      UPDATE merchant_subscriptions SET started_at = started_at - make_interval(days => ${days}::int)
       WHERE merchant_id = ${who.merchantId}::uuid AND status = 'active'`;
    await prisma.$executeRaw`
      UPDATE store_orders SET created_at = created_at - make_interval(days => ${days}::int)
       WHERE store_id = ${who.id}::uuid`;
    await Promise.all([sweepIdleStores(), sweepIdleStores()]);
  };
  const seen = async (who) => (await request(`/store/${who.slug}/products`)).status === 200;
  const mails = (who) =>
    prisma.notificationOutbox.findMany({
      where: {
        eventType: "subscription.store_idle",
        payload: { path: ["merchantId"], equals: who.merchantId },
      },
      orderBy: { createdAt: "asc" },
    });
  const told = async (who) => (await mails(who)).map((mail) => mail.payload.on);
  const enter = (who) =>
    request("/auth/merchant/login", {
      method: "POST",
      body: {
        identifier: `${who.slug.replace(/-(?=m\d+$)/, ".")}@codiq.test`,
        password: "PlanMerchants!2026",
      },
    });
  const hire = (who) =>
    hireInRole(request, base, {
      ...who,
      testId,
      tag: `e${who.slug.slice(-2)}`,
      roleCode: "store_staff",
    });
  const employeeEnters = async (who) => {
    const answer = await request(`/auth/staff/stores/${who.slug}/login`, {
      method: "POST",
      body: {
        email: `${testId}.e${who.slug.slice(-2)}@codiq.test`,
        password: `${testId}-e${who.slug.slice(-2)}-temp-pass`,
      },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.payload));
  };

  // ── 1. abandoned ───────────────────────────────────────────────────────────
  const gone = await free();
  await pass(gone, 82);
  assert.deepEqual(await told(gone), [], "nothing is said on the eighty-second day");
  await pass(gone, 1);
  assert.deepEqual(await told(gone), [inDays(7)], "one mail a week before, whoever passes twice");
  const [mail] = await mails(gone);
  assert.deepEqual([mail.storeId, mail.recipientKind], [null, "account"], "no switch turns it off");
  const letter = renderMessage(mail);
  const day = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "long", timeZone: "UTC" });
  assert.ok(letter.subject.includes(day.format(new Date(inDays(7)))), letter.subject);
  for (const words of [/لا يُحذف/, /موظفك/, /الباقة المجانية/]) assert.match(letter.body, words);
  await pass(gone, 6);
  assert.equal(await seen(gone), true, "seen to the last day");
  const before = await standing(prisma, gone.merchantId);
  await pass(gone, 1);
  assert.equal(await seen(gone), false, "out of sight on the ninetieth");
  const { stores, ...inside } = await standing(prisma, gone.merchantId);
  const { stores: storesBefore, ...insideBefore } = before;
  assert.deepEqual(inside, insideBefore, "nothing in it is touched");
  assert.deepEqual(stores, [{ ...storesBefore[0], isActive: false }], "nor is its status");
  await pass(gone, 30);
  assert.equal((await told(gone)).length, 1, "and it is told once");
  const back = await enter(gone);
  assert.equal(back.status, 200, JSON.stringify(back.payload));
  assert.equal(back.payload.redirectTo, `/merchant/stores/${gone.slug}/dashboard`);
  assert.equal(await seen(gone), true, "back with his sign-in");
  assert.deepEqual(await standing(prisma, gone.merchantId), before, "as it was");
  await pass(gone, 82);
  assert.equal((await told(gone)).length, 1, "and its days begin again");

  // ── 2. used by somebody ────────────────────────────────────────────────────
  const staffed = await free();
  await hire(staffed);
  await pass(staffed, 60);
  await employeeEnters(staffed);
  await pass(staffed, 60);
  assert.deepEqual([await seen(staffed), await told(staffed)], [true, []], "only he enters");
  await pass(staffed, 25);
  assert.equal((await told(staffed)).length, 1);
  await employeeEnters(staffed);
  await pass(staffed, 7);
  assert.equal(await seen(staffed), true, "his sign-in after the mail keeps it");
  await pass(staffed, 76);
  await pass(staffed, 7);
  assert.equal(await seen(staffed), false);
  await employeeEnters(staffed);
  assert.equal(await seen(staffed), true, "and brings back one that went");

  const managed = await free();
  const manager = { email: `${testId}.manager@codiq.test`, password: "Provision123!" };
  const seated = await request("/merchant/team", {
    method: "POST",
    token: managed.token,
    body: {
      ...{ email: manager.email, temporaryPassword: manager.password },
      ...{ displayName: "مدير المتاجر", roleCode: "manager" },
    },
  });
  assert.equal(seated.status, 201, JSON.stringify(seated.payload));
  await pass(managed, 83);
  await pass(managed, 7);
  assert.equal(await seen(managed), false);
  const door = `/auth/staff/stores/${managed.slug}/login`;
  assert.equal((await request(door, { method: "POST", body: manager })).status, 200);
  assert.equal(await seen(managed), true, "and so does one of the merchant's own team");

  for (const source of ["pos", "storefront"]) {
    const selling = await free();
    const order = storeOrderMaker(prisma, selling.id, source);
    await pass(selling, 60);
    await order({ source, status: "completed" });
    await pass(selling, 60);
    assert.deepEqual([await seen(selling), await told(selling)], [true, []], source);
    await pass(selling, 23);
    assert.deepEqual(await told(selling), [inDays(7)], "counted from the last of them");
    await order({ source, status: "completed" });
    await pass(selling, 7);
    assert.equal(await seen(selling), true, `${source}: one after the mail keeps it`);
    await pass(selling, 76);
    assert.equal((await told(selling)).length, 2, "and the next time it is told again");
  }

  // ── 3. never without the week ──────────────────────────────────────────────
  const late = await free();
  await pass(late, 200);
  assert.deepEqual([await seen(late), await told(late)], [true, [inDays(7)]]);
  await pass(late, 6);
  assert.equal(await seen(late), true);
  await pass(late, 1);
  assert.equal(await seen(late), false);

  // ── 4. the free plan alone ─────────────────────────────────────────────────
  const paying = await next();
  await paying.moveTo("growth");
  await pass(paying, 200);
  assert.deepEqual(
    [await seen(paying), await told(paying)],
    [true, []],
    "«باقة 45» has no such day"
  );
  await paying.moveTo("free");
  await pass(paying, 82);
  assert.deepEqual(await told(paying), [], "the days begin with the free plan");
  await pass(paying, 1);
  await pass(paying, 7);
  assert.equal(await seen(paying), false);
  await paying.moveTo("growth");
  assert.equal(await seen(paying), true, "a larger plan brings it back, before he enters");

  // ── 5. a suspension ────────────────────────────────────────────────────────
  const stopped = await free();
  await pass(stopped, 83);
  await pass(stopped, 7);
  const write = (data) => prisma.store.update({ where: { id: stopped.id }, data });
  await write({ status: "suspended" });
  await enter(stopped);
  assert.equal(await seen(stopped), false, "a sign-in does not lift a suspension");
  await write({ status: "active" });
  assert.equal(await seen(stopped), true, "the platform does");

  console.log(JSON.stringify({ suite: "idle-stores", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
}
