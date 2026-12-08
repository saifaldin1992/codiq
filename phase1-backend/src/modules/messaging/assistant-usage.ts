/**
 * ر-د (ق-266) — what the model trial costs and whether it helps, for the owner (messages.moderate).
 *
 * Cost: calls, tokens and an estimate in dollars at the published list price of the model used.
 * Help: the shoppers' own ratings when a conversation closes (ر-أ) — conversations the model took
 * part in beside the rest of the same period. Samsung measures its desk by the customer's own
 * post-chat survey, and so does this.
 */
import { Prisma } from "@prisma/client";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { modelSettings, PRICES } from "./assistant-model.js";

type RatingRow = {
  trial: boolean;
  count: number;
  avg_score: number | null;
  resolved: number | null;
};
const side = (row?: RatingRow) => ({
  count: row?.count ?? 0,
  averageScore: row?.avg_score === null || !row ? null : Math.round(row.avg_score * 100) / 100,
  resolvedRate: row?.resolved === null || !row ? null : Math.round(row.resolved * 1000) / 1000,
});

export async function assistantUsage(days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const db = dbForPlatformDesk();
  const groups = await db.assistantModelCall.groupBy({
    by: ["model", "outcome", "action"],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true, latencyMs: true },
  });
  const total = { calls: 0, routed: 0, unclear: 0, rejected: 0, failed: 0, input: 0, output: 0 };
  let latency = 0;
  let usd: number | null = 0;
  const byAction: Record<string, number> = {};
  for (const group of groups) {
    const count = group._count._all;
    const input = group._sum.inputTokens ?? 0;
    const output = group._sum.outputTokens ?? 0;
    total.calls += count;
    total[group.outcome as "routed" | "unclear" | "rejected" | "failed"] += count;
    total.input += input;
    total.output += output;
    latency += group._sum.latencyMs ?? 0;
    if (group.action) byAction[group.action] = (byAction[group.action] ?? 0) + count;
    const price = PRICES[group.model];
    usd = price && usd !== null ? usd + (input * price[0] + output * price[1]) / 1_000_000 : null;
  }
  const ratings = await db.$queryRaw<RatingRow[]>(Prisma.sql`
    SELECT EXISTS (SELECT 1 FROM assistant_model_calls c
                    WHERE c.conversation_id = r.conversation_id) AS trial,
           count(*)::int AS count,
           avg(r.score)::float AS avg_score,
           avg(r.resolved::int)::float AS resolved
      FROM conversation_ratings r
     WHERE r.created_at >= ${since}
     GROUP BY 1`);
  const settings = modelSettings();
  return {
    ...settings,
    days,
    calls: total.calls,
    routed: total.routed,
    unclear: total.unclear,
    rejected: total.rejected,
    failed: total.failed,
    byAction,
    inputTokens: total.input,
    outputTokens: total.output,
    averageLatencyMs: total.calls ? Math.round(latency / total.calls) : null,
    estimatedUsd: usd === null ? null : Math.round(usd * 10_000) / 10_000,
    ratings: {
      trial: side(ratings.find((row) => row.trial)),
      rest: side(ratings.find((row) => !row.trial)),
    },
  };
}
