/**
 * Ideas study س-2 — «ما يقوله المشترون»: how often each quick tag appears in a
 * store's order ratings, as a share of all its ratings. The tags were already
 * collected under the stars (market-orders/reasons.ts); nothing new is asked of
 * the shopper.
 */
import { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { RATING_TAGS } from "../market-orders/reasons.js";

/** Below this, «100% توصيل سريع» would be one shopper's opinion dressed as a statistic. */
const MIN_RATINGS = 3;
const PRAISE = new Set([
  "fast_delivery",
  "good_packaging",
  "as_described",
  "polite_courier",
  "good_value",
]);

type TagCount = { tag: string; ratings: number };

/** Pure: shares out of `total`, most-mentioned first, praise and complaints apart. */
export function summarizeRatingTags(total: number, counts: TagCount[]) {
  if (total < MIN_RATINGS) return { ratings: total, praise: [], complaints: [] };
  const byCode = new Map(counts.map((row) => [row.tag, row.ratings]));
  const rows = RATING_TAGS.map((tag) => ({
    code: tag.code,
    label: tag.label,
    percent: Math.round(((byCode.get(tag.code) ?? 0) * 100) / total),
  }))
    .filter((row) => row.percent > 0)
    .sort((a, b) => b.percent - a.percent);
  return {
    ratings: total,
    praise: rows.filter((row) => PRAISE.has(row.code)),
    complaints: rows.filter((row) => !PRAISE.has(row.code)),
  };
}

export async function marketStoreRatingSummary(storeId: string) {
  const db = await dbForStore(storeId);
  const [totals, counts] = await Promise.all([
    db.orderRating.count({ where: { storeId } }),
    db.$queryRaw<TagCount[]>(Prisma.sql`
      SELECT tag, count(DISTINCT r.id)::int AS ratings
        FROM order_ratings r, unnest(r.tags) AS tag
       WHERE r.store_id = ${storeId}::uuid
       GROUP BY tag`),
  ]);
  return summarizeRatingTags(totals, counts);
}
