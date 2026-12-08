/**
 * The store's service figures, measured — never typed in by the store. Samsung's desk tells the
 * customer how long the wait is and asks, at the end, how it went; these are the two numbers.
 *
 *   typical reply — the median time between a buyer's message and the store's next answer, over
 *                   the last 30 days; nothing until there are three answers to measure.
 *   satisfaction  — the customers' ratings of closed conversations, over the last 90 days.
 */
import { dbForStore } from "../../db/tenant-router.js";

const MIN_SAMPLES = 3;

export async function typicalReplyMinutes(storeId: string): Promise<number | null> {
  const db = await dbForStore(storeId);
  const [row] = await db.$queryRaw<{ seconds: number | null; samples: bigint }[]>`
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY gap) AS seconds, count(*) AS samples
    FROM (
      SELECT extract(epoch FROM m.created_at - lag(m.created_at) OVER w) AS gap,
             m.author_kind, lag(m.author_kind) OVER w AS previous
      FROM conversation_messages m
      JOIN conversations c ON c.id = m.conversation_id
      WHERE c.store_id = ${storeId}::uuid
        AND m.created_at > now() - interval '30 days'
        AND m.author_kind <> 'assistant'
      WINDOW w AS (PARTITION BY m.conversation_id ORDER BY m.created_at, m.id)
    ) answered
    WHERE author_kind IN ('merchant', 'staff') AND previous IN ('shopper', 'customer')`;
  if (!row || Number(row.samples) < MIN_SAMPLES || row.seconds === null) return null;
  return Math.max(1, Math.round(Number(row.seconds) / 60));
}

/** «خلال …» — a band, not a promise: the assistant never promises a time (spec §٣). */
export function replyLabel(minutes: number) {
  if (minutes <= 10) return "خلال دقائق";
  if (minutes <= 60) return "خلال ساعة";
  if (minutes <= 240) return "خلال بضع ساعات";
  if (minutes <= 1440) return "خلال يوم";
  return "خلال أيام";
}

async function satisfaction(storeId: string) {
  const db = await dbForStore(storeId);
  const [row] = await db.$queryRaw<
    { ratings: bigint; average: number | null; resolved: number | null }[]
  >`
    SELECT count(*) AS ratings, avg(score)::float AS average,
           avg(CASE WHEN resolved THEN 1 ELSE 0 END)::float AS resolved
    FROM conversation_ratings
    WHERE store_id = ${storeId}::uuid AND created_at > now() - interval '90 days'`;
  const ratings = Number(row?.ratings ?? 0);
  return {
    ratings,
    average: ratings ? Math.round(Number(row!.average) * 10) / 10 : null,
    resolvedShare: ratings ? Math.round(Number(row!.resolved) * 100) : null,
  };
}

/** What the store's inbox shows above the list. */
export async function serviceFigures(storeId: string) {
  const [minutes, rated] = await Promise.all([typicalReplyMinutes(storeId), satisfaction(storeId)]);
  return {
    typicalReplyMinutes: minutes,
    typicalReply: minutes === null ? null : replyLabel(minutes),
    satisfaction: rated,
  };
}
