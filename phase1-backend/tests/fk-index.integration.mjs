/**
 * Review batch 11 — every foreign key that points at a table the app HARD-deletes from has an
 * index starting with its columns.
 *
 * Postgres indexes the referenced side of a foreign key, never the referencing side. Deleting a
 * parent row makes it look the children up by the key's columns (to cascade, null or refuse):
 * with no index starting with them, every deleted row is a full scan of the child table. The app
 * hard-deletes in two places — the trash purge (products, categories) and the retention job
 * (old notification rows) — and a product's children are the big tables: its inventory
 * movements, its images, its notifications, the carts and wishlists that hold it.
 *
 * An index whose FIRST columns are the key's, in any order, serves the lookup — and so does one
 * led by a single key column that picks out a few rows (a product id); one led by `store_id`
 * alone does not, a store has thousands. The tables below are the parents the code deletes
 * from; a new hard delete adds its table here.
 *
 * ق-557 — and the rows an order is read WITH, on every checkout and every page that shows it:
 * the ORM asks for them by `order_id` alone. Without an index starting with it, one order reads
 * every order's rows, and (SERIALIZABLE) each checkout then conflicts with every other.
 */
import assert from "node:assert/strict";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");

const HARD_DELETED = ["products", "product_categories", "product_images", "notification_outbox"];

const rows = await prisma.$queryRaw`
  SELECT c.conname, c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
         ARRAY(SELECT a.attname::text FROM unnest(c.conkey) k
                 JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k) AS columns,
         EXISTS (
           SELECT 1 FROM pg_index i
            WHERE i.indrelid = c.conrelid
              AND (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] @> c.conkey
              AND (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] <@ c.conkey
         ) OR EXISTS (
           -- or led by one key column that picks out a few rows: a product id, not the store
           SELECT 1 FROM pg_index i
             JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
            WHERE i.indrelid = c.conrelid AND i.indkey[0] = ANY(c.conkey)
              AND a.attname <> 'store_id'
         ) AS indexed
    FROM pg_constraint c
   WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
     AND c.confrelid::regclass::text = ANY(${HARD_DELETED})
   ORDER BY 2, 1`;
const missing = rows
  .filter((row) => !row.indexed)
  .map((row) => `${row.child} (${row.columns.join(", ")}) → ${row.parent}`);
assert.ok(rows.length > 10, `the catalog lists the keys (found ${rows.length})`);
assert.deepEqual(missing, [], `Deleting a parent scans these children:\n  ${missing.join("\n  ")}`);

const readByOrder = await prisma.$queryRaw`
  SELECT a.attrelid::regclass::text AS child
    FROM pg_attribute a
   WHERE a.attname = 'order_id'
     AND a.attrelid::regclass::text = ANY(${["order_items", "order_status_events"]})
     AND NOT EXISTS (
       SELECT 1 FROM pg_index i
        WHERE i.indrelid = a.attrelid AND i.indkey[0] = a.attnum AND i.indpred IS NULL)`;
assert.deepEqual(readByOrder, [], "one order's rows are found without reading the rest");

console.log(JSON.stringify({ suite: "fk-index", status: "passed", keys: rows.length }));
await prisma.$disconnect();
