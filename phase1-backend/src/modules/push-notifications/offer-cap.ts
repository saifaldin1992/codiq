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
 * the same moment cannot both take his third. ق-581: many shoppers in one transaction, and each
 * told of one offer once — whoever carries on after a stopped server finds who was told.
 */
import type { PrismaClient } from "@prisma/client";

const WEEKLY_OFFER_CAP = 3;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** What is being told: a store's broadcast, or an hour of deals. */
export type Offer = { source: "broadcast" | "deal"; id: string };

/**
 * Counts `offer` against the week of each of `shopperIds`, and answers those to tell now: not
 * the ones whose three are spent, nor the ones already told of this very offer.
 */
export async function claimOffers(
  db: PrismaClient,
  shopperIds: string[],
  offer: Offer,
  now = new Date()
): Promise<Set<string>> {
  const weekAgo = new Date(now.getTime() - WEEK_MS);
  const claimed = await db.$transaction(async (tx) => {
    // In one order everywhere, so two offers to the same people wait and never deadlock.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(key) FROM (
        SELECT DISTINCT hashtext('offer-push:' || id) AS key
          FROM unnest(${shopperIds}::text[]) AS id ORDER BY key) AS keys`;
    return tx.$queryRaw<{ shopper_id: string }[]>`
      INSERT INTO shopper_marketing_pushes (shopper_id, source, sent_at, offer_id)
      SELECT s.id, ${offer.source}, ${now}, ${offer.id}::uuid
        FROM shoppers s
       WHERE s.id = ANY(${shopperIds}::uuid[])
         AND (SELECT count(*) FROM shopper_marketing_pushes p
               WHERE p.shopper_id = s.id AND p.sent_at > ${weekAgo}) < ${WEEKLY_OFFER_CAP}
          ON CONFLICT (shopper_id, offer_id) DO NOTHING
      RETURNING shopper_id`;
  });
  return new Set(claimed.map((row) => row.shopper_id));
}
