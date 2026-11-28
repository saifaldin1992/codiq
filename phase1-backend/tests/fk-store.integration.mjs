/**
 * Review batch 11 — a row of one store never points at another store's row.
 *
 * Every tenant table carries `store_id`. A foreign key from one of them to another store-owned
 * table is only half a tenant check: `ledger_entries.order_id → store_orders(id)` accepts ANY
 * order, so a ledger line of store A could name an order of store B and the database would
 * say yes. The schema closes this two ways, and this test asks the catalog that every such key
 * is closed by one of them:
 *   - the key includes `store_id` (`(product_id, store_id) → products(id, store_id)`), or
 *   - a BEFORE trigger on the child compares the parent's store with the row's
 *     (`codiq_guard_store_match(parent, column)`, or one of the five older guards below).
 *
 * Then it tries: for every such key with a row to copy, it inserts a copy of that row pointing
 * at a parent of ANOTHER store and expects the refusal (the guard fires before any unique
 * check, so the copy needs no fresh ids). And it asks the data: no existing row disagrees with
 * its parent's store.
 */
import assert from "node:assert/strict";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");

/** The guards written before the generic one, by the child column each one checks. */
const OLDER_GUARDS = new Map([
  ["products.category_id", "products_guard_category_store"],
  ["product_images.product_id", "product_images_guard_store"],
  ["inventory_movements.product_id", "inventory_movements_guard_store"],
  ["product_variants.product_id", "product_variants_guard_store"],
  ["order_status_events.order_id", "order_status_events_guard_store"],
]);

const keys = await prisma.$queryRaw`
  SELECT c.conname, c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
         a.attname::text AS column,
         ARRAY(SELECT t.tgname::text FROM pg_trigger t WHERE t.tgrelid = c.conrelid
                 AND NOT t.tgisinternal) AS triggers,
         ARRAY(SELECT encode(t.tgargs, 'escape') FROM pg_trigger t JOIN pg_proc p
                 ON p.oid = t.tgfoid WHERE t.tgrelid = c.conrelid
                AND p.proname = 'codiq_guard_store_match') AS generic
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
   WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
     AND array_length(c.conkey, 1) = 1
     AND EXISTS (SELECT 1 FROM pg_attribute s WHERE s.attrelid = c.conrelid
                   AND s.attname = 'store_id' AND NOT s.attisdropped)
     AND EXISTS (SELECT 1 FROM pg_attribute s WHERE s.attrelid = c.confrelid
                   AND s.attname = 'store_id' AND NOT s.attisdropped)
   ORDER BY 2, 4`;
assert.ok(keys.length > 10, `the catalog lists the single-column keys (found ${keys.length})`);

// 1. every key is closed
const open = keys.filter((key) => {
  const older = OLDER_GUARDS.get(`${key.child}.${key.column}`);
  if (older) return !key.triggers.includes(older);
  // tgargs is NUL-separated: "parent\000column\000"
  return !key.generic.some((args) => args === `${key.parent}\\000${key.column}\\000`);
});
const named = (key) => `${key.child}.${key.column} → ${key.parent}`;
assert.deepEqual(
  open.map(named),
  [],
  `Keys that accept another store's row:\n  ${open.map(named).join("\n  ")}`
);

// 2. the existing rows agree with their parents
const disagreeing = [];
for (const key of keys) {
  const [row] = await prisma.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM "${key.child}" c
       JOIN "${key.parent}" p ON p.id = c."${key.column}"
      WHERE c.store_id IS NOT NULL AND p.store_id IS NOT NULL AND c.store_id <> p.store_id`
  );
  if (row.n > 0) disagreeing.push(`${named(key)}: ${row.n} rows`);
}
assert.deepEqual(
  disagreeing,
  [],
  `Rows naming another store's parent:\n  ${disagreeing.join("\n  ")}`
);

// 3. a copy pointing at another store's parent is refused
const ROLLBACK = new Error("rollback");
const refused = [];
const accepted = [];
const inconclusive = [];
for (const key of keys) {
  const columns = await prisma.$queryRaw`
    SELECT attname::text AS name FROM pg_attribute
     WHERE attrelid = ${key.child}::regclass AND attnum > 0 AND NOT attisdropped
       AND attgenerated = '' ORDER BY attnum`;
  const value = (name) => {
    if (name === key.column) return "o.id";
    return name === "id" ? "gen_random_uuid()" : `r."${name}"`;
  };
  const sql = `INSERT INTO "${key.child}" (${columns.map((c) => `"${c.name}"`).join(", ")})
    SELECT ${columns.map((c) => value(c.name)).join(", ")} FROM "${key.child}" r
      JOIN LATERAL (SELECT id FROM "${key.parent}" o
                     WHERE o.store_id <> r.store_id LIMIT 1) o ON true
     WHERE r."${key.column}" IS NOT NULL AND r.store_id IS NOT NULL LIMIT 1`;
  try {
    await prisma.$transaction(async (tx) => {
      if ((await tx.$executeRawUnsafe(sql)) > 0) accepted.push(named(key));
      throw ROLLBACK; // never keep the copy, nor an empty transaction
    });
  } catch (error) {
    if (error === ROLLBACK) continue; // accepted, or no row to copy
    // A unique or check constraint refusing the copy proves nothing either way.
    if (/CODIQ_[A-Z_]*STORE_MISMATCH/.test(String(error.message))) refused.push(named(key));
    else inconclusive.push(`${named(key)}: ${String(error.message).split("\n").at(-1)}`);
  }
}
// The money key gets a probe of its own, so it never depends on rows other suites left: inside a
// transaction that is rolled back, two stores of one merchant, an order in the second, and a
// ledger line for the first that names it.
const tag = `fkstore${Date.now()}`;
const [merchant, storeA, storeB, order] = ["a1", "b1", "b2", "c1"].map(
  (end) => `00000000-0000-4000-8000-0000000000${end}`
);
const ledgerProbe = [
  `INSERT INTO merchants (id, email, password_hash, business_name)
     VALUES ('${merchant}', '${tag}@example.test', 'x', 'probe')`,
  `INSERT INTO stores (id, merchant_id, name, slug, default_subdomain)
     VALUES ('${storeA}', '${merchant}', 'a', '${tag}-a', '${tag}-a'),
            ('${storeB}', '${merchant}', 'b', '${tag}-b', '${tag}-b')`,
  `INSERT INTO store_orders (id, store_id, order_number, status, customer_name, total_iqd)
     VALUES ('${order}', '${storeB}', '${tag}', 'new', 'probe', 0)`,
  `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd,
     delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
   VALUES ('${storeA}', '${order}', 'order_completed', 0, 0, 0, 0, 'probe')`,
];
await assert.rejects(
  prisma.$transaction(async (tx) => {
    for (const sql of ledgerProbe) await tx.$executeRawUnsafe(sql);
    throw ROLLBACK;
  }),
  /CODIQ_STORE_MISMATCH/,
  "a ledger line naming another store's order is refused"
);
assert.deepEqual(
  accepted,
  [],
  `Accepted a row naming another store's parent:\n  ${accepted.join("\n  ")}`
);

console.log(
  JSON.stringify({ suite: "fk-store", status: "passed", keys: keys.length, refused, inconclusive })
);
await prisma.$disconnect();
