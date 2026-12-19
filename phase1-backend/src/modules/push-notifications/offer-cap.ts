/**
 * ق-322 — at most three offer pushes a week for each shopper, from every store and every deal
 * hour together. Order updates and a store's replies are not offers and are never counted.
 *
 * Why three: in the published surveys a weekly notice is switched off by about one user in ten,
 * two to five a week by more than a third (Localytics 2017; Buildfire). A shopper follows many
 * stores; without a cap of his own, each store's one-a-week would add up to the number that
 * makes him switch everything off — order updates with it.
 *
 * Serialised per shopper (an advisory lock for the transaction), so two broadcasts sending at
 * the same moment cannot both take his third.
 */
import type { PrismaClient } from "@prisma/client";

const WEEKLY_OFFER_CAP = 3;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Takes one of his offers for this week; false when the three are spent. */
export async function claimOfferPush(
  db: PrismaClient,
  shopperId: string,
  source: "broadcast" | "deal",
  now = new Date()
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`offer-push:${shopperId}`}))`;
    const used = await tx.shopperMarketingPush.count({
      where: { shopperId, sentAt: { gt: new Date(now.getTime() - WEEK_MS) } },
    });
    if (used >= WEEKLY_OFFER_CAP) return false;
    await tx.shopperMarketingPush.create({ data: { shopperId, source, sentAt: now } });
    return true;
  });
}
