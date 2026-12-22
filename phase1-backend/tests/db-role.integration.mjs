/**
 * ق-402 — the role the server signs in as, tried on a real database.
 *
 * The grants are applied exactly as a deploy applies them (`applyAppRole`, the step after every
 * migration), then a connection on that role tries what the server does and what it must not:
 *
 *   1. it reads and writes rows, adds to every record, and deleting a product still empties the
 *      link in its stock movements (the database does that as the table's owner);
 *   2. it cannot change or erase a record — but for emptying what names a customer (ق-405) —
 *      change the schema, empty a table or rewrite the migrations' history;
 *   3. a table created by a later migration is covered: every record of `db-foundation` is locked;
 *   4. a statement past its limit is stopped, and the shopper is told to try again (503), not that
 *      the server broke;
 *   5. a server on the owner's role reports it at start; on this role it reports nothing.
 *
 * Run: pnpm db:role
 */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

const ownerUrl = assertSafeTestDatabaseUrl(
  process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL
);
const { prisma: owner } = await import("../src/db/prisma.ts");
const { appRoleUrl, reportAppRole } = await import("../src/db/app-role.ts");
const { applyAppRole } = await import("../scripts/apply-app-role.ts");
const { classifyError } = await import("../src/http/errors.ts");
const { FORGOTTEN, RECORDS } = await import("./helpers/records.mjs");

// CI's other suites sign in with the job's password: this one leaves it as it is.
const password = process.env.CODIQ_APP_DB_PASSWORD ?? randomBytes(24).toString("base64url");
assert.equal(await applyAppRole(ownerUrl, password), "applied");
assert.equal(
  await applyAppRole(ownerUrl, undefined),
  "applied",
  "a second migration re-applies it"
);
const server = new PrismaClient({ datasourceUrl: appRoleUrl(ownerUrl, password) });

class Undo extends Error {}
/** The SQLSTATE the statement is refused with, or null when it is taken. Nothing is kept. */
async function refusal(sql, client = server) {
  try {
    await client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(sql);
      throw new Undo();
    });
  } catch (error) {
    if (error instanceof Undo) return null;
    return error.meta?.code ?? error.message;
  }
}
const DENIED = "42501";

try {
  const [{ role }] = await server.$queryRaw`SELECT current_user::text AS role`;
  assert.equal(role, "codiq_app");

  // 1. the server's own work
  const tag = `role-${randomUUID().slice(0, 8)}`;
  await server
    .$transaction(async (tx) => {
      const merchant = await tx.merchant.create({
        data: { email: `${tag}@codiq.test`, passwordHash: "x", businessName: tag },
      });
      const store = await tx.store.create({
        data: { merchantId: merchant.id, name: tag, slug: tag, defaultSubdomain: tag },
      });
      const product = await tx.product.create({
        data: { storeId: store.id, sku: tag, name: tag, priceIqd: 1000, stockQuantity: 5 },
      });
      const movement = await tx.inventoryMovement.create({
        data: { storeId: store.id, productId: product.id, delta: 5, reason: "probe" },
      });
      const lookup = await tx.customerReliabilityLookup.create({
        data: {
          storeId: store.id,
          actorKind: "merchant",
          phoneNormalized: "+9647700000000",
          source: "lookup",
        },
      });
      const forgotten = await tx.customerReliabilityLookup.update({
        where: { id: lookup.id },
        data: { phoneNormalized: null },
      });
      assert.equal(forgotten.phoneNormalized, null, "a customer's number leaves the record");
      await tx.product.update({ where: { id: product.id }, data: { priceIqd: 2000 } });
      await tx.productVariant.deleteMany({ where: { productId: product.id } });
      await tx.product.delete({ where: { id: product.id } });
      const kept = await tx.inventoryMovement.findUniqueOrThrow({ where: { id: movement.id } });
      assert.equal(kept.productId, null, "the purged product's link is emptied");
      assert.equal(kept.productName, tag, "…and its movement stays");
      throw new Undo();
    })
    .catch((error) => {
      if (!(error instanceof Undo)) throw error;
    });

  // 2 and 3. what it must not do
  for (const table of RECORDS) {
    const column = table === "settlements" ? "note" : "id";
    assert.equal(
      await refusal(`UPDATE ${table} SET ${column} = ${column}`),
      DENIED,
      `UPDATE ${table}`
    );
    assert.equal(await refusal(`DELETE FROM ${table}`), DENIED, `DELETE ${table}`);
    assert.equal(await refusal(`TRUNCATE ${table} CASCADE`), DENIED, `TRUNCATE ${table}`);
    const [{ adds }] = await server.$queryRaw`
      SELECT has_table_privilege(${table}, 'INSERT') AS adds`;
    assert.equal(adds, true, `${table}: a line is added`);
  }
  const changeable = await server.$queryRaw`
    SELECT table_name || '.' || column_name AS name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = ANY(${RECORDS})
       AND has_column_privilege(table_name::text, column_name::text, 'UPDATE') ORDER BY 1`;
  assert.deepEqual(
    changeable.map((row) => row.name),
    FORGOTTEN,
    "ق-405: of a record the role reaches only what names a customer"
  );
  for (const sql of [
    "CREATE TABLE role_probe (id int)",
    "ALTER TABLE stores ADD COLUMN probe int",
    "DROP TABLE stores CASCADE",
    "ALTER TABLE ledger_entries DISABLE TRIGGER ALL",
    "DELETE FROM _prisma_migrations",
    "SET LOCAL session_replication_role = replica",
  ])
    assert.equal(await refusal(sql), DENIED, sql);

  // 4. nothing waits for ever
  const limits = await server.$queryRaw`
    SELECT name, setting::int AS ms FROM pg_settings
     WHERE name IN ('statement_timeout', 'lock_timeout', 'idle_in_transaction_session_timeout')`;
  assert.deepEqual(
    Object.fromEntries(limits.map((row) => [row.name, row.ms])),
    {
      statement_timeout: 30_000,
      lock_timeout: 10_000,
      idle_in_transaction_session_timeout: 60_000,
    },
    "the role's limits reach the connection"
  );
  const stopped = await server
    .$transaction([
      server.$executeRawUnsafe("SET LOCAL statement_timeout = '50ms'"),
      server.$queryRawUnsafe("SELECT 1 FROM pg_sleep(2)"),
    ])
    .then(
      () => null,
      (error) => error
    );
  assert.ok(stopped, "a statement past its limit is stopped");
  const answer = classifyError(stopped, { method: "GET", path: "/", headers: {} });
  assert.equal(answer.status, 503, "…and the answer is «try again», not «the server broke»");
  assert.equal(answer.error.code, "TRANSACTION_CONTENTION");

  // 5. said at start
  const said = [];
  const log = (message, facts) => said.push([message, facts]);
  await reportAppRole(server, log);
  assert.deepEqual(said, [], "on its own role the server has nothing to report");
  await reportAppRole(owner, log);
  assert.equal(said[0]?.[0], "database.role_unrestricted", "on the owner's role it says so");

  console.log(JSON.stringify({ suite: "db-role", status: "passed", records: RECORDS.length }));
} finally {
  await server.$disconnect();
  await owner.$disconnect();
}
