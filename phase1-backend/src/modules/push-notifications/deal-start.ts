/**
 * ق-322 (second slice) — «بدأ عرض الساعة» on the phone of a shopper who follows the store.
 *
 * Only to a shopper who ticked «والعروض أيضاً»: a deal is an offer, and that box is his yes to
 * offers. One notice per shopper per hour, however many of the stores he follows are in it, and
 * within his three offers a week (offer-cap.ts).
 *
 * WHEN: the worker's tick is half an hour, and a deal hour starts on the hour. So each tick
 * announces any hour already running and arms a timer for every hour that starts before the next
 * tick. A timer lost to a restart is caught by the next tick; taking the hour up
 * (push_announced_at, in one UPDATE, renewed while it is told) keeps two workers, or a timer and a
 * tick, from announcing it together. An hour a stopped server left half told is finished while it
 * runs (ق-558, send-offer.ts); `push_finished_at` closes it.
 */
import { dbForMarket } from "../../db/tenant-router.js";
import { JOB_TICK_MS } from "../../jobs/scheduler.js";
import { logger } from "../../logging/logger.js";
import { TARGET } from "./deliver.js";
import { sendOffer, takenBefore } from "./send-offer.js";
import { vapidKeys } from "./vapid.js";

/** Timers already set in this process, by slot — a tick does not set a second one. */
const armed = new Set<string>();

const published = { campaign: { isPublished: true } } as const;

/** Each following shopper and the first of his followed stores in this hour, by name. */
async function followersOf(slotId: string) {
  const db = dbForMarket();
  const deals = await db.marketDeal.findMany({
    where: { slotId, status: "approved" },
    select: { storeId: true },
    distinct: ["storeId"],
  });
  const stores = await db.store.findMany({
    where: { id: { in: deals.map((deal) => deal.storeId) } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const follows = await db.shopperFollowedStore.findMany({
    where: { storeId: { in: stores.map((store) => store.id) } },
    select: { shopperId: true, storeId: true },
  });
  const named = new Map(stores.map((store) => [store.id, store.name]));
  const perShopper = new Map<string, string[]>();
  for (const follow of follows)
    perShopper.set(follow.shopperId, [
      ...(perShopper.get(follow.shopperId) ?? []),
      named.get(follow.storeId) ?? "",
    ]);
  return perShopper;
}

function noticeOf(storeNames: string[], slotId: string, campaignSlug: string) {
  const [first] = storeNames.sort();
  const body =
    storeNames.length > 1
      ? `بدأ عرض الساعة في ${first} ومتاجر أخرى تتابعها.`
      : `بدأ عرض الساعة في ${first}.`;
  const url = `/market/campaign/${encodeURIComponent(campaignSlug)}`;
  return { title: "عرض الساعة", body, url, tag: `deal-slot-${slotId}` };
}

async function announceSlot(slotId: string, campaignSlug: string) {
  const db = dbForMarket();
  const perShopper = await followersOf(slotId);
  const targets = await db.pushSubscription.findMany({
    where: { shopperId: { in: Array.from(perShopper.keys()) }, marketing: true },
    select: { ...TARGET, shopperId: true },
  });
  const mails = targets.map((target) => ({
    target,
    message: noticeOf(perShopper.get(target.shopperId ?? "") ?? [], slotId, campaignSlug),
  }));
  const mark = (data: { pushAnnouncedAt: Date } | { pushFinishedAt: Date }) =>
    db.marketDealSlot.update({ where: { id: slotId }, data });
  // ق-322: a deal hour is an offer, and counts toward his three a week (offer-cap.ts).
  const told = await sendOffer(db, { source: "deal", id: slotId }, mails, () =>
    mark({ pushAnnouncedAt: new Date() })
  );
  await mark({ pushFinishedAt: new Date() });
  return told;
}

/** Every hour already running that nobody is telling: taken up by one server, then told. */
export async function announceStartedDeals(now = new Date()) {
  if (!vapidKeys()) return { slots: 0, shoppers: 0 };
  const db = dbForMarket();
  const unattended = {
    pushFinishedAt: null,
    OR: [{ pushAnnouncedAt: null }, { pushAnnouncedAt: { lt: takenBefore(now) } }],
  };
  const due = await db.marketDealSlot.findMany({
    where: { startsAt: { lte: now }, endsAt: { gt: now }, ...unattended, ...published },
    select: { id: true, campaign: { select: { slug: true } } },
  });
  let slots = 0;
  let shoppers = 0;
  for (const slot of due) {
    const taken = await db.marketDealSlot.updateMany({
      where: { id: slot.id, ...unattended },
      data: { pushAnnouncedAt: new Date() },
    });
    if (taken.count !== 1) continue;
    slots += 1;
    shoppers += await announceSlot(slot.id, slot.campaign.slug);
  }
  return { slots, shoppers };
}

/** A timer for every hour that starts before the next tick could see it. */
export async function armDealStarts(now = new Date(), horizonMs = JOB_TICK_MS + 60_000) {
  if (!vapidKeys()) return 0;
  const soon = await dbForMarket().marketDealSlot.findMany({
    where: {
      startsAt: { gt: now, lte: new Date(now.getTime() + horizonMs) },
      pushAnnouncedAt: null,
      ...published,
    },
    select: { id: true, startsAt: true },
  });
  const fresh = soon.filter((slot) => !armed.has(slot.id));
  for (const slot of fresh) {
    armed.add(slot.id);
    const timer = setTimeout(
      () => {
        armed.delete(slot.id);
        announceStartedDeals().catch((error) =>
          logger.warn("push.deal_start_failed", { err: error })
        );
      },
      slot.startsAt.getTime() - now.getTime() + 1_000
    );
    timer.unref();
  }
  return fresh.length;
}

/** The worker's job: what is running now, and what starts before the next tick. */
export async function dealStartJob() {
  const announced = await announceStartedDeals();
  return { ...announced, armed: await armDealStarts() };
}
