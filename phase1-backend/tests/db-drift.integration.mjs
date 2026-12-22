/**
 * ق-402 — the schema file and the database the migrations build say the same thing.
 *
 * `prisma/schema.prisma` is what the code is typed from; `prisma/migrations` is what runs. When the
 * two part ways the code reads a column the database does not have, or believes a delete cascades
 * when it is refused, and nothing says so. This asks Prisma for the difference (`migrate diff`) and
 * refuses every line of it, except the ways of writing this database Prisma has no words for:
 *
 *   - a key or an index under another name, when the database has the same one;
 *   - `ON UPDATE`: no id is ever updated, and the migrations leave it at NO ACTION;
 *   - an index Prisma cannot describe (partial, trigram, vector, an expression);
 *   - `ON DELETE SET NULL (one of two columns)`: the schema says NoAction and a comment says why;
 *   - `updated_at`: the database fills it for a row written by hand, the client for its own;
 *   - a generated column, which is never null, and a sequence, which Prisma keeps for itself.
 *
 * Anything else is a migration that was never written, or a line of the schema that was not.
 *
 * Run: pnpm db:drift
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

const url = assertSafeTestDatabaseUrl(
  process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL
);
const { prisma } = await import("../src/db/prisma.ts");

const diff = spawnSync(
  "npx",
  ["prisma", "migrate", "diff", "--script", "--from-url", url].concat([
    "--to-schema-datamodel",
    process.env.CODIQ_DRIFT_SCHEMA ?? "prisma/schema.prisma",
  ]),
  { encoding: "utf8", shell: process.platform === "win32" }
);
assert.equal(diff.status, 0, diff.stderr);
const statements = diff.stdout
  .replace(/^--.*$/gm, "")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

const keys = await prisma.$queryRaw`
  SELECT conname::text AS name, conrelid::regclass::text AS child,
         pg_get_constraintdef(oid) AS definition
    FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace`;
const indexes = await prisma.$queryRaw`
  SELECT i.relname::text AS name, t.relname::text AS table, x.indisunique AS unique,
         (x.indpred IS NOT NULL OR x.indexprs IS NOT NULL OR am.amname <> 'btree') AS unsayable,
         ARRAY(SELECT a.attname::text FROM unnest(x.indkey) WITH ORDINALITY k(attnum, place)
                 JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
                ORDER BY k.place) AS columns
    FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_class t ON t.oid = x.indrelid
    JOIN pg_am am ON am.oid = i.relam
   WHERE i.relnamespace = 'public'::regnamespace`;

/** A key as «child(columns) → parent(columns), on delete …», whatever it is called. */
const said = (child, definition) => {
  const [, columns, parent, target, rest] =
    /FOREIGN KEY \(([^)]*)\) REFERENCES "?(\w+)"? ?\(([^)]*)\)(.*)$/.exec(definition);
  const names = (list) => list.replace(/["\s]/g, "");
  const onDelete = /ON DELETE (CASCADE|RESTRICT|SET NULL|SET DEFAULT)/.exec(rest)?.[1];
  // NO ACTION and RESTRICT refuse the same delete; Prisma writes the second.
  return `${child}(${names(columns)}) → ${parent}(${names(target)}) ${onDelete ?? "RESTRICT"}`;
};
const inDatabase = new Map(keys.map((key) => [key.name, said(key.child, key.definition)]));
const inSchema = new Map();
const dropped = [];
const partial = new Set(
  keys.filter((key) => /SET NULL \(/.test(key.definition)).map((key) => inDatabase.get(key.name))
);
const SAID_ELSEWHERE = [
  /^\w+: ALTER COLUMN "updated_at" DROP DEFAULT$/,
  /^\w+: ALTER COLUMN "is_low_stock" SET NOT NULL$/,
  /^\w+: RENAME CONSTRAINT "\w+" TO "\w+"$/,
  /^support_tickets: ALTER COLUMN "number" (DROP|SET) DEFAULT/,
  /^DROP SEQUENCE "support_ticket_number_seq"$/,
];
const explained = (line) => SAID_ELSEWHERE.some((pattern) => pattern.test(line));
const indexNamed = new Map(indexes.map((index) => [index.name, index]));
const problems = [];

for (const statement of statements) {
  const table = /^ALTER TABLE "(\w+)"/.exec(statement)?.[1];
  const drop = /DROP CONSTRAINT "(\w+)"/.exec(statement)?.[1];
  const add = /ADD CONSTRAINT "(\w+)" (FOREIGN KEY .*)$/.exec(statement);
  if (table && drop) dropped.push(drop);
  else if (table && add) inSchema.set(add[1], said(table, add[2]));
  else if (/^ALTER INDEX "\w+" RENAME TO "\w+"$/.test(statement)) continue;
  else if (/^DROP INDEX/.test(statement)) {
    const name = /"(\w+)"/.exec(statement)[1];
    const index = indexNamed.get(name);
    const again = statements.find((other) => other.startsWith("CREATE") && sameIndex(other, index));
    if (!index.unsayable && !again) problems.push(`index ${name} is not in schema.prisma`);
  } else if (/^CREATE (UNIQUE )?INDEX/.test(statement)) {
    if (!indexes.some((index) => sameIndex(statement, index)))
      problems.push(`no migration creates: ${statement}`);
  } else if (table) {
    const changes = statement
      .replace(/^ALTER TABLE "\w+" /, "")
      .split(/, (?=ALTER COLUMN|ADD COLUMN|DROP COLUMN)/);
    for (const change of changes)
      if (!explained(`${table}: ${change}`)) problems.push(`${table}: ${change}`);
  } else if (!explained(statement)) problems.push(statement);
}

/** The same columns of the same table in the same order: an index is its columns, not its name. */
function sameIndex(statement, index) {
  if (!index) return false;
  const [, unique, , table, list] =
    /^CREATE (UNIQUE )?INDEX "(\w+)" ON "(\w+)" ?\((.*)\)$/.exec(statement) ?? [];
  const columns = (list ?? "").split(",").map((part) => /"(\w+)"/.exec(part)?.[1]);
  return (
    table === index.table &&
    Boolean(unique) === index.unique &&
    columns.join() === index.columns.join()
  );
}

/** The key the database empties one column of, when the schema can only say NoAction. */
const asPartial = (key) => {
  const written = key.replace(/RESTRICT$/, "SET NULL");
  return partial.has(written) ? written : null;
};
const unmatched = new Set(dropped.map((name) => inDatabase.get(name)));
for (const [name, key] of inSchema)
  if (!unmatched.delete(key) && !unmatched.delete(asPartial(key)))
    problems.push(`schema.prisma says ${name}: ${key}`);
for (const key of unmatched) problems.push(`the database says ${key}`);

await prisma.$disconnect();
assert.deepEqual(
  problems.sort(),
  [],
  `schema.prisma and the migrations disagree:\n  ${problems.join("\n  ")}`
);
console.log(
  JSON.stringify({
    suite: "db-drift",
    status: "passed",
    keys: keys.length,
    indexes: indexes.length,
  })
);
