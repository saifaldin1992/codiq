/**
 * ق-341 — the rollback guard, and the claim one acknowledged migration rests on.
 *
 * Part 1 feeds migration-rollback.guard.mjs small synthetic folders and checks
 * what it refuses and what it lets through. Part 2 proves, on the migrated
 * test database, the reason written in 20261120140000_p30a_plan_versions:
 * the released code's INSERTs, which name neither plan_version_id nor a
 * version, still succeed after the column became NOT NULL.
 *
 * Run: pnpm migrate:rollback   (part 2 needs CODIQ_TEST_DATABASE_URL)
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

const guard = join(dirname(fileURLToPath(import.meta.url)), "migration-rollback.guard.mjs");
const OLD = "CREATE TABLE shops (id uuid PRIMARY KEY, name text);";

function run(migrations, reviewed) {
  const dir = mkdtempSync(join(tmpdir(), "rollback-guard-"));
  const all = { "001_released": OLD, ...migrations };
  for (const [folder, sql] of Object.entries(all)) {
    mkdirSync(join(dir, folder));
    writeFileSync(join(dir, folder, "migration.sql"), sql);
  }
  writeFileSync(join(dir, "RELEASED"), "001_released\n");
  if (reviewed) writeFileSync(join(dir, "ROLLBACK_REVIEWED.json"), JSON.stringify(reviewed));
  const out = spawnSync(process.execPath, [guard, dir], { encoding: "utf8" });
  rmSync(dir, { recursive: true, force: true });
  return { code: out.status, text: out.stdout + out.stderr };
}

const cases = [
  ["drops a released column", { "002": "ALTER TABLE shops DROP COLUMN name;" }, 1],
  ["renames a released column", { "002": "ALTER TABLE shops RENAME COLUMN name TO title;" }, 1],
  ["drops a released table", { "002": "DROP TABLE shops;" }, 1],
  ["retypes a released column", { "002": "ALTER TABLE shops ALTER COLUMN name TYPE varchar(9);" }, 1],
  ["NOT NULL column, no default", { "002": "ALTER TABLE shops ADD COLUMN city text NOT NULL;" }, 1],
  [
    "new column made NOT NULL later, no default",
    { "002": "ALTER TABLE shops ADD COLUMN city text;", "003": "ALTER TABLE shops ALTER COLUMN city SET NOT NULL;" },
    1,
  ],
  ["NOT NULL column with default", { "002": "ALTER TABLE shops ADD COLUMN city text NOT NULL DEFAULT 'x';" }, 0],
  [
    "new column given a default, then NOT NULL",
    {
      "002": "ALTER TABLE shops ADD COLUMN city text;",
      "003": "ALTER TABLE shops ALTER COLUMN city SET DEFAULT 'x', ALTER COLUMN city SET NOT NULL;",
    },
    0,
  ],
  ["table made and dropped inside the release", { "002": "CREATE TABLE tmp (id int);", "003": "DROP TABLE tmp;" }, 0],
  ["a column made and dropped inside the release", { "002": "ALTER TABLE shops ADD COLUMN x int;", "003": "ALTER TABLE shops DROP COLUMN x;" }, 0],
  ["acknowledged hazard", { "002": "-- rollback: nothing reads it\nALTER TABLE shops DROP COLUMN name;" }, 0],
  ["a hazard only in a comment", { "002": "-- ALTER TABLE shops DROP COLUMN name;\nSELECT 1;" }, 0],
];
for (const [label, migrations, expected] of cases) {
  const result = run(migrations);
  assert.equal(result.code, expected, `${label}: exit ${result.code}\n${result.text}`);
}
// An applied migration is reviewed beside RELEASED, not by editing it.
const dropName = { "002": "ALTER TABLE shops DROP COLUMN name;" };
assert.equal(run(dropName, { "002": "nothing reads it" }).code, 0);
assert.equal(run(dropName, { "003": "another migration" }).code, 1);
const acknowledged = JSON.parse(run(cases.at(-2)[1]).text).acknowledged;
assert.deepEqual(acknowledged[0].found, ["drops column shops.name"]);

// Part 2 — the released code's INSERTs on today's schema.
process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const testId = `mrb${Date.now().toString(36)}`;
try {
  const merchant = await registerMerchantDirect({
    ownerName: "تاجر",
    businessName: "متجر التراجع",
    phone: `+9647${String(Date.now()).slice(-9)}`,
    email: `${testId}@codiq.test`,
    password: "RollbackSafe!2026",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  const merchantId = merchant.payload.account.id;
  // A plan as the released code creates one: no version published for it.
  const [plan] = await prisma.$queryRawUnsafe(
    `INSERT INTO plans (code, name) VALUES ($1, $2) RETURNING id`,
    testId,
    "خطّة قديمة"
  );
  const [sub] = await prisma.$queryRawUnsafe(
    `INSERT INTO merchant_subscriptions (merchant_id, plan_id, status)
     VALUES ($1::uuid, $2::uuid, 'cancelled') RETURNING plan_version_id`,
    merchantId,
    plan.id
  );
  assert.ok(sub.plan_version_id, "the old INSERT was pinned to a version");
  const versions = await prisma.planVersion.findMany({ where: { planId: plan.id } });
  assert.deepEqual(
    versions.map((v) => v.version),
    [1]
  );
  await prisma.$executeRawUnsafe(`DELETE FROM merchant_subscriptions WHERE plan_id = $1::uuid`, plan.id);
  await prisma.$executeRawUnsafe(`DELETE FROM plans WHERE id = $1::uuid`, plan.id);
} finally {
  await prisma.$disconnect();
}
console.log(
  JSON.stringify({ suite: "migration-rollback", status: "passed", guardCases: cases.length, oldInsertPinned: true })
);
