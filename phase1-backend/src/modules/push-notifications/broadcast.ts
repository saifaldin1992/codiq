/**
 * ق-322 (third slice) — a store's message to the phones of its followers.
 *
 * WHO: the store's owner or manager (settings.manage; an API key never holds it). TO WHOM: the
 * shoppers who follow the store in the market AND ticked «والعروض أيضاً» on a phone.
 *
 * THE LIMITS, from the published surveys (offer-cap.ts says which):
 *   · one broadcast a week per store — a weekly notice is the rate most users keep;
 *   · three offers a week per shopper, from all stores and deal hours together (offer-cap.ts);
 *   · sent between 09:00 and 22:00 Baghdad time only: an offer that wakes him is switched off.
 *
 * The store writes the body; the title is its name and the link its market page, so nothing it
 * sends can pass for the platform or another store. Sending happens after the answer, in the
 * background: one server takes it up (started_at, renewed while it sends), and a broadcast nobody
 * is sending — the server restarted before it or in the middle — is taken up by the worker's next
 * tick and finished (ق-558, send-offer.ts).
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForMarket } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import { TARGET } from "./deliver.js";
import { WEEK_MS } from "./offer-cap.js";
import { sendOffer, takenBefore } from "./send-offer.js";
import { vapidKeys } from "./vapid.js";

/** Baghdad hours a broadcast may go out in: from 09:00 to before 22:00 (UTC+3, no DST). */
export const BROADCAST_HOURS = { from: 9, to: 22 } as const;
const BAGHDAD_OFFSET_HOURS = 3;
const HISTORY = 10;
/** A day: a part-sent broadcast older than that is no longer news. */
const NEWS_MS = 24 * 60 * 60 * 1000;

const baghdadHour = (now: Date) => (now.getUTCHours() + BAGHDAD_OFFSET_HOURS) % 24;
const inHours = (now: Date) =>
  baghdadHour(now) >= BROADCAST_HOURS.from && baghdadHour(now) < BROADCAST_HOURS.to;

const followerTargets = (storeId: string) =>
  dbForMarket().pushSubscription.findMany({
    where: { marketing: true, shopper: { followedStores: { some: { storeId } } } },
    select: { ...TARGET, shopperId: true },
  });

const VIEW = {
  id: true,
  body: true,
  createdAt: true,
  finishedAt: true,
  audience: true,
  reached: true,
} as const;

export async function broadcastOverview(store: { id: string; slug: string }, now = new Date()) {
  const db = dbForMarket();
  const [broadcasts, targets] = await Promise.all([
    db.storePushBroadcast.findMany({
      where: { storeId: store.id },
      select: VIEW,
      orderBy: { createdAt: "desc" },
      take: HISTORY,
    }),
    followerTargets(store.id),
  ]);
  const last = broadcasts[0]?.createdAt;
  const nextAllowedAt =
    last && now.getTime() - last.getTime() < WEEK_MS ? new Date(last.getTime() + WEEK_MS) : null;
  return {
    storeSlug: store.slug,
    broadcasts,
    audience: new Set(targets.map((target) => target.shopperId)).size,
    nextAllowedAt,
    hours: BROADCAST_HOURS,
    on: vapidKeys() !== null,
  };
}

/** Checks the three limits and records the broadcast; sending follows in the background. */
export async function createBroadcast(
  storeId: string,
  createdBy: string,
  body: string,
  now = new Date()
) {
  if (!vapidKeys()) {
    throw new HttpError(409, "PUSH_NOT_CONFIGURED", "الإشعارات غير مفعّلة على المنصّة بعد.");
  }
  if (!inHours(now)) {
    const hours = "يُرسَل الإشعار بين ٩ صباحاً و١٠ مساءً بتوقيت بغداد.";
    throw new HttpError(422, "PUSH_QUIET_HOURS", hours);
  }
  const db = dbForMarket();
  const created = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`push-broadcast:${storeId}`}))`;
    const recent = await tx.storePushBroadcast.findFirst({
      where: { storeId, createdAt: { gt: new Date(now.getTime() - WEEK_MS) } },
      select: { id: true },
    });
    if (recent) {
      throw new HttpError(429, "PUSH_BROADCAST_WEEKLY", "إشعار واحد للمتابعين في الأسبوع.");
    }
    return tx.storePushBroadcast.create({
      data: { storeId, createdBy, body, createdAt: now },
      select: VIEW,
    });
  });
  void sendBroadcast(created.id).catch((error) =>
    logger.warn("push.broadcast_failed", { err: error })
  );
  return created;
}

/** Not being sent by anyone: nobody took it up, or the server that did has stopped (ق-558). */
const unattended = (now: Date) => ({
  finishedAt: null,
  OR: [{ startedAt: null }, { startedAt: { lt: takenBefore(now) } }],
});

/** Takes up and sends one broadcast; a second caller finds it taken and does nothing. */
export async function sendBroadcast(id: string, now = new Date()) {
  const db = dbForMarket();
  const taken = await db.storePushBroadcast.updateMany({
    where: { id, ...unattended(now) },
    data: { startedAt: new Date() },
  });
  if (taken.count !== 1) return null;
  const broadcast = await db.storePushBroadcast.findUniqueOrThrow({
    where: { id },
    select: { body: true, store: { select: { id: true, name: true, slug: true } } },
  });
  const { store } = broadcast;
  const message = {
    title: store.name,
    body: broadcast.body,
    url: `/market/s/${encodeURIComponent(store.slug)}`,
    tag: `broadcast-${id}`,
  };
  const targets = await followerTargets(store.id);
  const mails = targets.map((target) => ({ target, message }));
  await sendOffer(db, { source: "broadcast", id }, mails, (reached) =>
    db.storePushBroadcast.update({
      where: { id },
      data: { startedAt: new Date(), reached: { increment: reached } },
    })
  );
  const audience = new Set(targets.map((target) => target.shopperId)).size;
  return db.storePushBroadcast.update({
    where: { id },
    data: { finishedAt: new Date(), audience },
    select: { audience: true, reached: true },
  });
}

/**
 * The worker's sweep: a broadcast nobody took up a minute after it was made, and one a stopped
 * server left part-sent, while it is still news. Never outside the hours a broadcast may go out.
 */
export async function broadcastSweepJob(now = new Date()) {
  if (!vapidKeys() || !inHours(now)) return { sent: 0 };
  const before = (ms: number) => new Date(now.getTime() - ms);
  const waiting = await dbForMarket().storePushBroadcast.findMany({
    where: {
      finishedAt: null,
      OR: [
        { startedAt: null, createdAt: { lt: before(60_000) } },
        { startedAt: { lt: takenBefore(now) }, createdAt: { gt: before(NEWS_MS) } },
      ],
    },
    select: { id: true },
    take: 50,
  });
  let sent = 0;
  for (const { id } of waiting) if (await sendBroadcast(id, now)) sent += 1;
  return { sent };
}
