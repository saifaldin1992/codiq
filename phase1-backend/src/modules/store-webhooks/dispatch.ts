/**
 * ق-331 — from an event to a delivered POST.
 *
 * An event becomes one row per endpoint that asked for it (same event id on each), and the first
 * attempt follows at once. A failure waits and tries again — 30 minutes, then 1, 2, 4, 8, 16 and
 * 24 hours: eight attempts (Shopify's count, though it spends them in four hours) over about 55
 * hours, inside Stripe's three days — a merchant's own system may be down for a whole night.
 * The retries ride the worker's tick (every 30 minutes, so the database can sleep), which is why
 * the first wait is 30 minutes and not one.
 *
 * ق-568: a message that fails all eight is lost, and the others go on. Three lost one after
 * another with nothing arriving between them stop the address (disabled_at): nothing more is
 * queued, and the merchant is told by mail and on his dashboard, where he turns it back on.
 *
 * Each attempt is CLAIMED first (attempts + 1 and next_attempt_at pushed ten minutes out, in one
 * UPDATE that requires the row still due), so the API's immediate attempt and a worker tick can
 * never both send it.
 */
import { randomUUID } from "node:crypto";
import { openSecret } from "../../auth/secret-box.js";
import { prisma } from "../../db/prisma.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { storeFeatureStopped } from "../../services/entitlement/switches.js";
import { logger } from "../../logging/logger.js";
import { postSigned } from "./send.js";
import { stopAddress } from "./stop.js";

const MINUTE = 60_000;
const BACKOFF_MS = [30, 60, 120, 240, 480, 960, 1440].map((minutes) => minutes * MINUTE);
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1;
/** Messages lost one after another before their address is stopped. */
const LOST_TO_STOP = 3;
const CLAIM_MS = 10 * MINUTE;
const KEEP_DAYS = 30;

type Payload = { id: string; type: string; createdAt: string; store: string; data: object };

export async function enqueueWebhookEvent(storeId: string, type: string, data: object) {
  const db = await dbForStore(storeId);
  const hooks = await db.storeWebhook.findMany({
    where: { storeId, disabledAt: null, events: { has: type } },
    select: { id: true, store: { select: { slug: true } } },
  });
  if (hooks.length === 0 || (await storeFeatureStopped(storeId, "webhooks"))) return [];
  const eventId = randomUUID();
  const payload: Payload = {
    id: eventId,
    type,
    createdAt: new Date().toISOString(),
    store: hooks[0].store.slug,
    data,
  };
  const write = await dbForStoreWrite(storeId);
  await write.storeWebhookDelivery.createMany({
    data: hooks.map((hook) => ({ webhookId: hook.id, eventId, event: type, payload })),
  });
  const rows = await write.storeWebhookDelivery.findMany({
    where: { eventId },
    select: { id: true },
  });
  for (const row of rows)
    void attemptDelivery(storeId, row.id).catch((error) =>
      logger.warn("webhook.attempt_failed", { err: error })
    );
  return rows.map((row) => row.id);
}

/** One attempt, if the row is still due; returns what happened, or null if it was not ours. */
async function attemptDelivery(storeId: string, deliveryId: string, now = new Date()) {
  const db = await dbForStoreWrite(storeId);
  const claim = await db.storeWebhookDelivery.updateMany({
    where: { id: deliveryId, status: "pending", nextAttemptAt: { lte: now } },
    data: { attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + CLAIM_MS) },
  });
  if (claim.count !== 1) return null;
  const row = await db.storeWebhookDelivery.findUniqueOrThrow({
    where: { id: deliveryId },
    select: {
      eventId: true,
      event: true,
      payload: true,
      attempts: true,
      webhook: { select: { id: true, url: true, secretSealed: true, disabledAt: true } },
    },
  });
  if (row.webhook.disabledAt) {
    await db.storeWebhookDelivery.update({
      where: { id: deliveryId },
      data: { status: "failed", lastError: "الرابط موقوف" },
    });
    return { ok: false, status: null, error: "الرابط موقوف" };
  }
  const result = await postSigned(
    row.webhook.url,
    openSecret("webhook-signing-secret", row.webhook.secretSealed),
    {
      "codiq-event": row.event,
      "codiq-event-id": row.eventId,
      "codiq-delivery-attempt": String(row.attempts),
    },
    JSON.stringify(row.payload),
    now
  );
  await recordAttempt(db, deliveryId, row.webhook.id, row.attempts, result, now);
  return result;
}

async function recordAttempt(
  db: Awaited<ReturnType<typeof dbForStoreWrite>>,
  deliveryId: string,
  webhookId: string,
  attempts: number,
  result: Awaited<ReturnType<typeof postSigned>>,
  now: Date
) {
  const last = { lastStatus: result.status, lastError: result.error };
  if (result.ok) {
    await db.storeWebhookDelivery.update({
      where: { id: deliveryId },
      data: { ...last, status: "delivered", deliveredAt: now },
    });
    await db.storeWebhook.update({
      where: { id: webhookId },
      data: { lastSuccessAt: now, lostInARow: 0 },
    });
    return;
  }
  if (attempts >= MAX_ATTEMPTS) {
    await db.storeWebhookDelivery.update({
      where: { id: deliveryId },
      data: { ...last, status: "failed" },
    });
    const { lostInARow } = await db.storeWebhook.update({
      where: { id: webhookId },
      data: { lostInARow: { increment: 1 } },
      select: { lostInARow: true },
    });
    if (lostInARow >= LOST_TO_STOP) await stopAddress(db, webhookId, result.status, now);
    return;
  }
  await db.storeWebhookDelivery.update({
    where: { id: deliveryId },
    data: { ...last, nextAttemptAt: new Date(now.getTime() + BACKOFF_MS[attempts - 1]) },
  });
}

/**
 * The worker's tick: every delivery that is due, oldest first, and the log trimmed to 30 days.
 * Reads the shared cell, as every cross-store sweep does today (tenant-router.ts says why).
 */
export async function webhookSweepJob(now = new Date()) {
  const due = await prisma.storeWebhookDelivery.findMany({
    where: { status: "pending", nextAttemptAt: { lte: now } },
    select: { id: true, webhook: { select: { storeId: true } } },
    orderBy: { nextAttemptAt: "asc" },
    take: 200,
  });
  let delivered = 0;
  for (const row of due) {
    const result = await attemptDelivery(row.webhook.storeId, row.id, now);
    if (result?.ok) delivered += 1;
  }
  const trimmed = await prisma.storeWebhookDelivery.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - KEEP_DAYS * 24 * 60 * MINUTE) } },
  });
  return { due: due.length, delivered, trimmed: trimmed.count };
}
