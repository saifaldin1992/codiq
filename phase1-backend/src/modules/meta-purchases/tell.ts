/**
 * ق-570 — from an order to what Meta is told of it: its purchase at once, and its delivery when the
 * customer has it. An order that ends any other way tells nothing more.
 *
 * What fails is tried again as a store's webhooks are (30 minutes, then 1, 2, 4, 8, 16 and 24
 * hours), on the worker's turn. Each try is claimed first, in one UPDATE that requires the row
 * still due, so the server and the worker never both send it. What his browser said is emptied with
 * the last word, or when no more is coming.
 */
import { Prisma, type PrismaClient } from "@prisma/client";
import { dbForPlatformDesk, dbForStoreWrite } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import { metaPurchasesAccess } from "../../services/meta-purchases-access.js";
import { eventsFor, TOLD_OF } from "./events.js";
import { postToMeta } from "./send.js";

const MINUTE = 60_000;
const WAITS_MS = [30, 60, 120, 240, 480, 960, 1440].map((minutes) => minutes * MINUTE);
const CLAIM_MS = 10 * MINUTE;
/** How long a purchase waits for its delivery, and how long its row is kept. */
const KEEP_MS = 30 * 24 * 60 * MINUTE;

/** What has become of the orders since, of one order or of all: received, or ended without it. */
function noteMoved(db: PrismaClient, now: Date, orderId?: string) {
  const which = orderId ? Prisma.sql`AND m.order_id = ${orderId}::uuid` : Prisma.empty;
  return db.$executeRaw`
    UPDATE meta_purchases m
       SET received_at = CASE WHEN o.status = 'completed' THEN o.status_updated_at END,
           browser = CASE WHEN o.status = 'completed' THEN m.browser END,
           next_attempt_at = CASE WHEN o.status = 'completed'
                                  THEN COALESCE(m.next_attempt_at, ${now}) END
      FROM store_orders o
     WHERE o.id = m.order_id AND m.browser IS NOT NULL ${which}
       AND ((o.status = 'completed' AND m.received_at IS NULL)
            OR o.status IN ('cancelled', 'rejected', 'returned'))`;
}

/** `delivery`: its delivery was told too, and there is no more to say. */
async function noteTold(db: PrismaClient, orderId: string, delivery: boolean) {
  const now = new Date();
  await db.$executeRaw`
    UPDATE meta_purchases
       SET attempts = 0, told_at = COALESCE(told_at, ${now}),
           receipt_told_at = CASE WHEN ${delivery} THEN ${now} END,
           browser = CASE WHEN ${delivery} THEN NULL ELSE browser END,
           next_attempt_at = CASE WHEN NOT ${delivery} AND browser IS NOT NULL
                                   AND received_at IS NOT NULL THEN ${now} END
     WHERE order_id = ${orderId}::uuid`;
}

type Answered = Prisma.StoreMarketingSettingsUpdateInput;
/** What the merchant reads beside his key. */
const noteAnswer = (db: PrismaClient, storeId: string, data: Answered) =>
  db.storeMarketingSettings.updateMany({ where: { storeId }, data });

async function tryLater(db: PrismaClient, orderId: string, attempts: number, now: Date) {
  const wait = WAITS_MS[attempts - 1];
  await db.metaPurchase.updateMany({
    where: { orderId },
    data: wait
      ? { nextAttemptAt: new Date(now.getTime() + wait) }
      : { nextAttemptAt: null, browser: Prisma.DbNull },
  });
}

/** Tells what is due of this order; false when there is nothing, or Meta did not take it. */
export async function tellDue(
  storeId: string,
  orderId: string,
  now = new Date()
): Promise<boolean> {
  const db = await dbForStoreWrite(storeId);
  const claim = await db.metaPurchase.updateMany({
    where: { orderId, nextAttemptAt: { lte: now } },
    data: { attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + CLAIM_MS) },
  });
  if (claim.count !== 1) return false;
  const row = await db.metaPurchase.findUniqueOrThrow({
    where: { orderId },
    select: { attempts: true, ...TOLD_OF },
  });
  const access = await metaPurchasesAccess(storeId);
  const events = eventsFor(row, now);
  // Closed for now is a try that failed: it may open again before the last one.
  const answer = access && events.length ? await postToMeta(access, events) : null;
  if (answer?.ok) await noteAnswer(db, storeId, { metaToldAt: now, metaRefusal: null });
  else if (answer?.refusal) await noteAnswer(db, storeId, { metaRefusal: answer.refusal });
  if (!access || (answer && !answer.ok)) {
    await tryLater(db, orderId, row.attempts, now);
    return false;
  }
  await noteTold(db, orderId, row.receivedAt !== null);
  // Received while its purchase was on the way: its delivery is due now.
  if (!row.receivedAt) await tellDue(storeId, orderId, new Date());
  return true;
}

/** Subscribed to order.status_changed. */
export async function orderMoved(storeId: string, orderId: string) {
  const moved = await noteMoved(await dbForStoreWrite(storeId), new Date(), orderId);
  if (moved) await tellDue(storeId, orderId, new Date());
}

/** The worker's turn: moves no event told of, what is due, and rows past their time. */
export async function metaPurchasesSweepJob(now = new Date()) {
  const db = dbForPlatformDesk();
  await noteMoved(db, now);
  const due = await db.metaPurchase.findMany({
    where: { nextAttemptAt: { lte: now } },
    select: { orderId: true, storeId: true },
    orderBy: { nextAttemptAt: "asc" },
    take: 200,
  });
  let told = 0;
  for (const { storeId, orderId } of due)
    try {
      if (await tellDue(storeId, orderId, now)) told += 1;
    } catch (error) {
      logger.warn("meta_purchase.tell_failed", { err: error });
    }
  const { count: trimmed } = await db.metaPurchase.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - KEEP_MS) } },
  });
  return { due: due.length, told, trimmed };
}
