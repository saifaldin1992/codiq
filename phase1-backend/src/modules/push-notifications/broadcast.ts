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
 * background: claimed once (started_at, NULL → now), and a broadcast nobody claimed — the server
 * restarted in between — is picked up by the worker's next tick.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForMarket } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import { deliver, TARGET } from "./deliver.js";
import { claimOfferPush, WEEK_MS } from "./offer-cap.js";
import { vapidKeys } from "./vapid.js";

/** Baghdad hours a broadcast may go out in: from 09:00 to before 22:00 (UTC+3, no DST). */
export const BROADCAST_HOURS = { from: 9, to: 22 } as const;
const BAGHDAD_OFFSET_HOURS = 3;
const HISTORY = 10;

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

/** Claims and sends one broadcast; a second caller finds it claimed and does nothing. */
export async function sendBroadcast(id: string) {
  const db = dbForMarket();
  const claim = await db.storePushBroadcast.updateMany({
    where: { id, startedAt: null },
    data: { startedAt: new Date() },
  });
  if (claim.count !== 1) return null;
  const broadcast = await db.storePushBroadcast.findUniqueOrThrow({
    where: { id },
    select: { body: true, store: { select: { id: true, name: true, slug: true } } },
  });
  const { store } = broadcast;
  const perShopper = new Map<string, Awaited<ReturnType<typeof followerTargets>>>();
  for (const target of await followerTargets(store.id)) {
    if (!target.shopperId) continue;
    perShopper.set(target.shopperId, [...(perShopper.get(target.shopperId) ?? []), target]);
  }
  const message = {
    title: store.name,
    body: broadcast.body,
    url: `/market/s/${encodeURIComponent(store.slug)}`,
    tag: `broadcast-${id}`,
  };
  let reached = 0;
  for (const [shopperId, targets] of Array.from(perShopper)) {
    if (!(await claimOfferPush(db, shopperId, "broadcast"))) continue;
    if ((await deliver(db, targets, message)).sent > 0) reached += 1;
  }
  await db.storePushBroadcast.update({
    where: { id },
    data: { finishedAt: new Date(), audience: perShopper.size, reached },
  });
  return { audience: perShopper.size, reached };
}

/** The worker's sweep: a broadcast still unclaimed a minute after it was made. */
export async function broadcastSweepJob(now = new Date()) {
  if (!vapidKeys()) return { sent: 0 };
  const waiting = await dbForMarket().storePushBroadcast.findMany({
    where: { startedAt: null, createdAt: { lt: new Date(now.getTime() - 60_000) } },
    select: { id: true },
    take: 50,
  });
  let sent = 0;
  for (const { id } of waiting) if (await sendBroadcast(id)) sent += 1;
  return { sent };
}
