/**
 * Review batch 12 — a suite leaves the platform's shared settings as it found them.
 *
 * The suites share one database, in order. Most tables are a store's, and each suite makes its
 * own stores. A handful are the PLATFORM's — its plans and their limits, its settings and
 * published contacts, the market's settings — and a suite that changes one and walks away
 * changes every suite after it. Batch 12 fingerprinted these tables after every CI step and
 * found three that did: phase 16 left the `growth` plan at a new price and store limit, M7a
 * left the market's help contacts, and PC-1 left the platform's contact details.
 *
 * `sharedState()` is the fingerprint (one md5 per table, ignoring ids and timestamps, so a row
 * deleted and recreated with the same content is the same); a suite takes it before its first
 * write and asserts it again at the end of its `finally`, after restoring what it changed.
 */
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

export const SHARED_TABLES = [
  "plans",
  "plan_features",
  "platform_settings",
  "market_settings",
  "feature_flags",
  "capabilities",
  "notification_event_kinds",
  "reserved_store_slugs",
  "services",
  "service_dependencies",
  "market_categories",
] as const;

export async function sharedState(prisma: PrismaClient): Promise<Record<string, string>> {
  const rows = await prisma.$queryRawUnsafe<{ name: string; digest: string }[]>(
    SHARED_TABLES.map(
      (table) =>
        `SELECT '${table}' AS name, md5(coalesce(string_agg(r, '|' ORDER BY r), '')) AS digest
           FROM (SELECT (to_jsonb(x) - 'id' - 'created_at' - 'updated_at')::text AS r
                   FROM ${table} x) rows`
    ).join(" UNION ALL ")
  );
  return Object.fromEntries(rows.map((row) => [row.name, row.digest]));
}

/** Asserts the shared tables are as `before` found them, naming the ones that are not. */
export async function assertSharedStateRestored(
  prisma: PrismaClient,
  before: Record<string, string>,
  suite: string
) {
  const after = await sharedState(prisma);
  const changed = SHARED_TABLES.filter((table) => after[table] !== before[table]);
  assert.deepEqual(changed, [], `${suite} left the platform's shared tables changed: ${changed}`);
}
