/**
 * ق-461 — a migration never keeps the shop waiting behind it.
 *
 * A throwaway database and two migrations of its own: one makes a table, the other changes it while
 * another connection is busy with it.
 *   1. It gives up its place after the limit: a sale that comes meanwhile is answered.
 *   2. When the table is free it runs, once, and nothing is left marked as failed.
 *   3. A table that stays busy ends the run with a refusal, the table as it was, and the next run
 *      starts clean.
 *   4. A migration that is wrong is not tried again.
 *
 * Run: pnpm migrate:lock-wait   (needs CODIQ_TEST_DATABASE_URL; makes and drops its own database)
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "pg";
import { migratePatiently, withLockTimeout } from "../scripts/patient-migrate.ts";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

const base = assertSafeTestDatabaseUrl(
  process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL
);
const DATABASE = "codiq_ci_lockwait_test";
const on = (name) => Object.assign(new URL(base), { pathname: `/${name}` }).toString();
const connect = async (name) => {
  const client = new Client({ connectionString: on(name) });
  await client.connect();
  return client;
};

const folder = mkdtempSync(path.join(tmpdir(), "codiq-lock-wait-"));
const schema = path.join(folder, "schema.prisma");
writeFileSync(
  schema,
  'datasource db {\n  provider = "postgresql"\n  url      = env("DATABASE_URL")\n}\n'
);
const migration = (name, sql) => {
  mkdirSync(path.join(folder, "migrations", name), { recursive: true });
  writeFileSync(path.join(folder, "migrations", name, "migration.sql"), sql);
};
writeFileSync(
  (mkdirSync(path.join(folder, "migrations")),
  path.join(folder, "migrations", "migration_lock.toml")),
  'provider = "postgresql"\n'
);
const run = (tries) =>
  migratePatiently(on(DATABASE), schema, { lockTimeoutMs: 700, tries, pauseMs: 500 });

const asked = new URL(withLockTimeout("postgresql://a:b@h:5432/d?schema=public", 700));
assert.equal(asked.searchParams.get("options"), "-c lock_timeout=700");
assert.equal(asked.searchParams.get("schema"), "public", "what the address said stays");

const admin = await connect("postgres");
await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${DATABASE}`);
const sale = await connect(DATABASE);
const busy = await connect(DATABASE);
const marks = async () =>
  (
    await sale.query(
      `SELECT migration_name AS name, finished_at IS NOT NULL AS done,
              rolled_back_at IS NOT NULL AS undone FROM _prisma_migrations ORDER BY started_at`
    )
  ).rows;
const columns = async () =>
  (
    await sale.query(
      `SELECT column_name AS name FROM information_schema.columns
        WHERE table_name = 'orders' ORDER BY ordinal_position`
    )
  ).rows.map((row) => row.name);

try {
  migration(
    "1_orders",
    "CREATE TABLE orders (id int PRIMARY KEY);\nINSERT INTO orders VALUES (1);"
  );
  assert.equal(await run(1), 0);

  // 1 + 2. Busy for nine seconds: longer than the limit, shorter than the patience.
  migration("2_note", "INSERT INTO orders VALUES (2);\nALTER TABLE orders ADD COLUMN note text;");
  await busy.query("BEGIN");
  await busy.query("SELECT * FROM orders");
  const free = setTimeout(() => void busy.query("COMMIT"), 9_000);
  let slowest = 0;
  const shop = { open: true };
  const sales = (async () => {
    while (shop.open) {
      const started = Date.now();
      await sale.query("SELECT count(*) FROM orders");
      slowest = Math.max(slowest, Date.now() - started);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  })();
  assert.equal(await run(20), 0, "it ran once the table was free");
  shop.open = false;
  await sales;
  clearTimeout(free);
  assert.ok(slowest < 2_000, `a sale behind the migration waited ${slowest} ms`);
  assert.ok(slowest > 300, `the migration did stand in front of a sale (${slowest} ms)`);
  assert.deepEqual(await columns(), ["id", "note"]);
  const { rows } = await sale.query("SELECT count(*)::int AS n FROM orders");
  assert.equal(rows[0].n, 2, "its first line ran once, whatever the number of tries");
  const second = (await marks()).filter((row) => row.name === "2_note");
  assert.ok(second.length > 1, "it was tried more than once");
  assert.equal(second.filter((row) => row.done).length, 1);
  assert.ok(second.every((row) => row.done || row.undone));

  // 3. Busy for longer than the patience.
  migration("3_total", "ALTER TABLE orders ADD COLUMN total int;");
  await busy.query("BEGIN");
  await busy.query("SELECT * FROM orders");
  assert.notEqual(await run(2), 0, "a table that stays busy ends the run");
  assert.deepEqual(await columns(), ["id", "note"], "the table is as it was");
  await busy.query("COMMIT");
  assert.equal(await run(1), 0, "and the next run starts clean");
  assert.deepEqual(await columns(), ["id", "note", "total"]);

  // 4. A wrong migration is refused at once, and stays marked for a person to look at.
  migration("4_wrong", "ALTER TABLE orders ADD COLUMN total int;");
  assert.notEqual(await run(5), 0);
  const wrong = (await marks()).filter((row) => row.name === "4_wrong");
  assert.deepEqual(wrong, [{ name: "4_wrong", done: false, undone: false }]);
  console.log(
    JSON.stringify({ suite: "migration-lock-wait", status: "passed", slowestSaleMs: slowest })
  );
} finally {
  await sale.end();
  await busy.end();
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  await admin.end();
  rmSync(folder, { recursive: true, force: true });
}
