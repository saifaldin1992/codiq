/**
 * ق-420 — what names a customer has a date to go. Two people used everything they could
 * (`helpers/lived-in-account.mjs`), and time passes:
 *
 *   1. the day before each window closes, nothing has gone;
 *   2. the day after: the prescription's picture (a year after the order ended), a ticket's
 *      pictures (a year after it closed), an answered contact message, the number and words of a
 *      WhatsApp record, a looked-up number, and a password link — each from its table, and the
 *      pictures from storage;
 *   3. what stays: the order with its amounts, the ticket with its words, the records themselves,
 *      and whatever is still open however old it is;
 *   4. while storage is down a picture's row stays too, so the next pass finds it.
 *
 * Run: pnpm personal-retention:test
 */
import assert from "node:assert/strict";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { messagingWorld } from "./helpers/messaging-world.mjs";
import {
  livedInCustomer,
  livedInShopper,
  newTag,
  ok,
  picture,
} from "./helpers/lived-in-account.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
process.env.CODIQ_SMTP_HOST = "smtp.invalid.test";
process.env.CODIQ_SMTP_FROM = "codiq@example.test";
process.env.CODIQ_PUBLIC_BASE_URL = "https://keep.example.test";
process.env.CODIQ_ENCRYPTION_KEY ??= "keep-test-root-not-a-secret-0123456789abcdef";
const testId = `keep${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const bucket = await startMotoBucket(4613, `codiq-${testId}`);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");
const { sweepOperationalRetention } = await import("../src/services/retention-job.ts");
const { RETENTION_DAYS } = await import("../src/services/retention.ts");

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
const DAY = 24 * 60 * 60 * 1000;
/** A sweep run `days` from now: every row made today is that old, and nothing is back-dated. */
const sweepIn = (days) =>
  sweepOperationalRetention({ now: new Date(Date.now() + days * DAY), batchSize: 2 });

const pictures = async () => {
  const listed = await bucket.s3.send(new ListObjectsV2Command({ Bucket: bucket.bucket }));
  return (listed.Contents ?? []).length;
};
/** This run's own rows: the suites before this one in the same database left theirs. */
const mine = { createdAt: { gte: new Date() } };
const held = async () => ({
  prescriptions: await prisma.orderPrescription.count({ where: mine }),
  ticketPictures: await prisma.supportTicketAttachment.count({ where: mine }),
  contact: await prisma.marketContactMessage.count({ where: mine }),
  whatsapp: await prisma.orderWhatsappSend.count({
    where: { ...mine, recipientPhone: { not: null } },
  }),
  lookups: await prisma.customerReliabilityLookup.count({
    where: { ...mine, phoneNormalized: { not: null } },
  }),
  resets: await prisma.passwordResetToken.count({ where: mine }),
});
const records = async () => ({
  whatsapp: await prisma.orderWhatsappSend.count(),
  lookups: await prisma.customerReliabilityLookup.count(),
  orders: await prisma.storeOrder.aggregate({ _count: true, _sum: { totalIqd: true } }),
  ticket: await prisma.supportTicket.findFirst({ select: { description: true } }),
});

let world;
try {
  world = await messagingWorld({ prisma, base, testId, digits });
  const given = { prisma, world, phone: `+96476${digits}3`, clearLimits };
  const shopper = await livedInShopper({ ...given, tag: newTag() });
  const customer = await livedInCustomer({ ...given, tag: newTag() });
  // A second prescription, on an order nobody has finished; a second message, not answered yet.
  const open = await customer.buy("second");
  await customer.send(`/account/orders/${open.id}/prescription`, "POST", undefined, {
    form: picture("prescription"),
  });
  const owner = await world.platformOwner();
  const { messages } = await ok(owner.request("/platform/market/contact-messages"), "messages");
  const handled = `/platform/market/contact-messages/${messages[0].id}/handled`;
  await ok(owner.request(handled, { method: "POST", body: { note: "تم" } }), "handled");
  await shopper.send("/market/contact", "POST", {
    kind: "question",
    name: "سائل",
    phone: given.phone,
    body: "سؤال لم يُجب بعد",
  });
  await prisma.supportTicket.updateMany({ data: { status: "closed", closedAt: new Date() } });

  // ── 1. inside every window ───────────────────────────────────────────────
  const start = await held();
  for (const [what, count] of Object.entries(start)) assert.ok(count > 0, `${what} is seeded`);
  assert.deepEqual([start.prescriptions, start.contact], [2, 2]);
  const kept = await records();
  const stored = await pictures();
  assert.deepEqual((await sweepIn(RETENTION_DAYS.passwordResetTokens - 1)).failed, []);
  assert.deepEqual(await held(), start, "nothing is due yet");
  assert.deepEqual((await sweepIn(RETENTION_DAYS.prescriptionImages - 1)).failed, []);
  assert.deepEqual(await held(), { ...start, resets: 0 }, "a link is gone after its month");

  // ── 4. storage is down on the day ────────────────────────────────────────
  process.env.PRODUCT_S3_BUCKET = "nowhere";
  const failed = (await sweepIn(RETENTION_DAYS.prescriptionImages + 1)).failed;
  assert.deepEqual(failed.sort(), ["order_prescriptions", "support_ticket_attachments"]);
  assert.equal((await held()).prescriptions, 2, "the row stays while its picture does");
  process.env.PRODUCT_S3_BUCKET = bucket.bucket;

  // ── 2 + 3. past every window ─────────────────────────────────────────────
  assert.deepEqual((await sweepIn(RETENTION_DAYS.prescriptionImages + 1)).failed, []);
  assert.deepEqual(await held(), {
    prescriptions: 1,
    ticketPictures: 0,
    contact: 1,
    whatsapp: 0,
    lookups: 0,
    resets: 0,
  });
  assert.equal((await prisma.orderPrescription.findFirstOrThrow({ where: mine })).orderId, open.id);
  assert.equal(await pictures(), stored - 2, "two pictures left storage with their rows");
  assert.deepEqual(await records(), kept, "the orders, the ticket and the records stay");
  await customer.signIn();
  const gone = await customer
    .send(`/account/orders/${customer.order.id}/prescription`, "GET")
    .catch((error) => error.message);
  assert.match(gone, /404.*سنة/, "his order says why there is no picture");
  console.log(JSON.stringify({ phase: "personal-retention", status: "passed", start }));
} finally {
  await world?.unlist();
  server.close();
  await bucket.stop();
  await prisma.$disconnect();
}
