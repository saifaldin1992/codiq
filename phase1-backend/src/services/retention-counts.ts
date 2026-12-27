/**
 * ق-547 — what is counted by the day, and links that were spent: rows nobody opens again, which
 * grow with every visit. The windows are in `retention.ts`; `retention-job.ts` runs these.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { RETENTION_DAYS } from "./retention.js";
import type { Sweep } from "./retention-personal.js";

/** `ctid`, because most of these have no single column to name a row by. */
function olderThan(table: string, column: string, retentionDays: number, also = "true"): Sweep {
  const [relation, moment, rest] = [table, column, also].map((text) => Prisma.raw(text));
  return {
    table,
    retentionDays,
    deleteBatch: (cutoff, limit) => prisma.$executeRaw`
      DELETE FROM ${relation} WHERE ctid = ANY(ARRAY(
        SELECT ctid FROM ${relation} WHERE ${moment} <= ${cutoff} AND ${rest} LIMIT ${limit}))`,
  };
}

export const COUNT_SWEEPS: readonly Sweep[] = [
  olderThan("store_visits_daily", "day", RETENTION_DAYS.dailyVisits),
  olderThan("product_views_daily", "day", RETENTION_DAYS.dailyVisits),
  olderThan("market_reel_views", "day", RETENTION_DAYS.reelViews),
  olderThan("market_search_terms", "day", RETENTION_DAYS.searchTerms),
  olderThan("shopper_marketing_pushes", "sent_at", RETENTION_DAYS.offerPushes),
  // One being handled («using») is a payment in the middle: it stays until it has ended.
  olderThan("checkout_tokens", "created_at", RETENTION_DAYS.paymentLinks, "status <> 'using'"),
];
