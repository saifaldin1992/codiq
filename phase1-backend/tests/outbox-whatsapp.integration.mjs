/**
 * ق-551 — the outbox carries a WhatsApp message, by a sandbox sender while no company is tied:
 *
 *   1. off for the platform: the message is put aside, and the sender hears nothing;
 *   2. on for one store: his message goes out once — two workers at one time, and the same event
 *      written twice — while another store's stays where it is;
 *   2ب. a plan that has no automatic WhatsApp sends none, though the platform is on (ق-558);
 *   3. a sender that does not answer is tried again; a number that is on no WhatsApp is not;
 *   4. no offer goes out by WhatsApp: nobody has agreed to one there;
 *   5. mail and WhatsApp are two carriers: one that is missing does not hold the other;
 *   6. no sender, a demo server: nothing leaves; production refuses to start with the sandbox;
 *   7. the queue takes no other channel, and no number a phone could not be dialled by.
 *
 * Run: pnpm outbox:whatsapp
 */
import assert from "node:assert/strict";
import { FakeNotificationProvider } from "./helpers/fake-notification-provider.ts";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { platformOwnerToken } from "./helpers/platform-owner.mjs";

const testId = `wa-outbox-${Date.now()}`;
const { prisma, server, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "outbox-whatsapp-test-secret-only-not-for-production"
);
const { processOutboxBatch } = await import("../src/notifications/outbox-worker.ts");
const { testSwitchBootRefusal } = await import("../src/config/session-weakness.ts");
const { sandboxSent } = await import("../src/notifications/whatsapp-provider.ts");

const MINUTE = 60 * 1000;
const start = Date.now();
const at = (minutes) => new Date(start + minutes * MINUTE);
const number = (tail) => `+96477${String(start).slice(-4)}${tail}`;

try {
  // The queue is shared by every suite, and this one counts what leaves it.
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE notification_outbox, storefront_rate_limits CASCADE"
  );
  await prisma.featureFlagRule.deleteMany({ where: { flag: { code: "whatsapp_messages" } } });
  const [first, second] = await Promise.all(
    ["a", "b"].map((tag, index) =>
      merchantWithOneStore(request, prisma, {
        ...{ testId, tag, phone: number(`111${index}`) },
        password: "OutboxWhatsApp!2026",
      })
    )
  );
  await prisma.notificationOutbox.deleteMany();
  const token = await platformOwnerToken(request, testId);

  const mail = new FakeNotificationProvider();
  const write = (store, tail, more = {}) =>
    prisma.notificationOutbox.create({
      data: {
        ...{ storeId: store.id, eventType: "order.status_changed", recipientKind: "customer" },
        ...{ channel: "whatsapp", recipient: number(tail) },
        payload: {
          ...{ storeName: "متجر أ", orderNumber: "ORD-7" },
          ...{ fromStatus: "processing", toStatus: "out_for_delivery" },
        },
        ...more,
      },
    });
  const pass = (minutes = 1, provider = mail) => processOutboxBatch(provider, { now: at(minutes) });
  const says = async ({ id }) => {
    const row = await prisma.notificationOutbox.findUniqueOrThrow({ where: { id } });
    return [row.status, row.lastOutcome];
  };
  const arrived = (tail) => sandboxSent.filter(({ to }) => to === number(tail));

  // 1 ─ off
  process.env.CODIQ_WHATSAPP_PROVIDER = "fake";
  const early = await write(first, "2201");
  await pass();
  assert.deepEqual(await says(early), ["skipped", "whatsapp_off"], "1: put aside");
  assert.equal(sandboxSent.length, 0, "1: the sender hears nothing");
  const { flags } = (await request("/platform/feature-flags", { token })).payload;
  const flag = flags.find(({ code }) => code === "whatsapp_messages");
  assert.equal(flag?.enabledDefault, false, "1: the owner has the switch, off");

  // 2 ─ on for the first store
  const opened = await request("/platform/feature-flags/whatsapp_messages/rules", {
    ...{ method: "POST", token },
    body: { scope: "store", enabled: true, storeSlug: first.slug },
  });
  assert.ok(opened.status < 300, JSON.stringify(opened.payload));
  const dedupeKey = `${testId}:out_for_delivery:whatsapp`;
  const sent = await write(first, "2202", { dedupeKey });
  await assert.rejects(write(first, "2202", { dedupeKey }), /Unique constraint/);
  const other = await write(second, "2203");
  await Promise.all([pass(), pass()]);
  await pass(20);
  assert.deepEqual(await says(sent), ["sent", "whatsapp_accepted"]);
  assert.equal(arrived("2202").length, 1, "2: once");
  const [{ body, event, key }] = arrived("2202");
  assert.match(body, /ORD-7 في متجر أ/, "2: the words of the message itself");
  assert.deepEqual([event, key], ["order.status_changed", sent.id]);
  assert.deepEqual(await says(other), ["skipped", "whatsapp_off"], "2: the other store is not on");

  // 2ب ─ a plan without it (ق-558)
  const { merchantId } = await prisma.store.findUniqueOrThrow({ where: { id: first.id } });
  const active = { merchantId, status: "active" };
  const { planId } = await prisma.merchantSubscription.findFirstOrThrow({ where: active });
  const free = await prisma.plan.findUniqueOrThrow({ where: { code: "free" } });
  const onPlan = (id) =>
    prisma.merchantSubscription.updateMany({ where: active, data: { planId: id } });
  await onPlan(free.id);
  const unpaid = await write(first, "2209");
  await pass(20);
  await onPlan(planId);
  assert.deepEqual(await says(unpaid), ["skipped", "whatsapp_off"], "2ب: the free plan's stays");

  // 3 ─ what the sender answers
  const silent = await write(first, "0001");
  const absent = await write(first, "0004");
  await pass(21);
  assert.deepEqual(await says(silent), ["retry_scheduled", "whatsapp_failed:TIMEOUT"]);
  assert.deepEqual(await says(absent), ["dead_letter", "whatsapp_failed:INVALID_RECIPIENT"]);
  const { failed } = (await request("/platform/mail/failed", { token })).payload;
  assert.deepEqual(
    failed.map(({ id, recipient }) => [id, recipient]),
    [[absent.id, "••••0004"]],
    "3: the owner's list says which number, by its last four"
  );

  // 4 ─ an offer
  const offer = await write(first, "2204", { eventType: "cart.abandoned" });
  await pass(22);
  assert.deepEqual(await says(offer), ["skipped", "whatsapp_no_consent"]);

  // 5 ─ two carriers
  const letter = { channel: "email", recipient: `${testId}.c@example.com` };
  const [message, post] = [await write(first, "2205"), await write(first, "", letter)];
  await pass(23, null);
  assert.deepEqual(await says(message), ["sent", "whatsapp_accepted"], "5: without a mail sender");
  assert.deepEqual(await says(post), ["skipped", "no_provider_configured"]);
  await write(first, "", letter);
  await pass(24);
  assert.equal(mail.sent.filter(({ to }) => to === letter.recipient).length, 1);
  assert.ok(
    mail.sent.every(({ channel, to }) => channel === "email" && to.includes("@")),
    "5: the mail sender was handed mail alone"
  );

  // 6 ─ nobody to send, and where the sandbox may not be
  process.env.CODIQ_WHATSAPP_PROVIDER = "";
  const nobody = await write(first, "2206");
  await pass(25);
  assert.deepEqual(await says(nobody), ["skipped", "whatsapp_not_configured"]);
  process.env.CODIQ_WHATSAPP_PROVIDER = "fake";
  process.env.CODIQ_DEMO_MODE = "true";
  const demo = await write(first, "2207");
  await pass(26);
  delete process.env.CODIQ_DEMO_MODE;
  assert.deepEqual(await says(demo), ["skipped", "whatsapp_not_configured"]);
  assert.deepEqual([...arrived("2206"), ...arrived("2207")], []);
  const production = { NODE_ENV: "production", CODIQ_WHATSAPP_PROVIDER: "fake" };
  assert.match(testSwitchBootRefusal(production) ?? "", /CODIQ_WHATSAPP_PROVIDER/);

  // 7 ─ what the queue refuses
  await assert.rejects(write(first, "2208", { channel: "pigeon" }), /notification_outbox_channel/);
  await assert.rejects(
    write(first, "", { recipient: "07701234567" }),
    /notification_outbox_whatsapp_number/
  );

  console.log(JSON.stringify({ suite: "outbox-whatsapp", status: "passed" }));
} finally {
  await prisma.$disconnect();
  server.close();
}
