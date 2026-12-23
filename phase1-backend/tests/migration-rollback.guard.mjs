/**
 * Guard — every unreleased migration keeps the released code working (ق-341).
 *
 * The release runs migrations first, then ships the new Worker. If the new
 * Worker fails its smoke test, the way back is the previous Worker version —
 * on a database that is ALREADY migrated. That is only safe when the previous
 * code still works on the new schema. A migration breaks it when, on a table
 * or column the released code knows, it:
 *   - drops the table, or a column;
 *   - renames the table, or a column;
 *   - changes a column's type, or makes it NOT NULL;
 *   - adds a NOT NULL column with no DEFAULT (the old INSERT does not name it).
 * Objects created after RELEASED are not the released code's business: making
 * and dropping them inside one release is free.
 *
 * Such a statement may still be right. Then its migration carries a line
 *   -- rollback: <why the released code survives it, or what to do instead>
 * (or, for a migration already applied somewhere, an entry in
 * ROLLBACK_REVIEWED.json beside RELEASED), which a reviewer reads; the guard lists every acknowledged migration so the
 * release checklist knows exactly where a plain Worker rollback stops.
 *
 * And a new migration does not keep the shop waiting (ق-461): its first statement is
 * `SET lock_timeout = '5s';`, and it is one transaction, so a file that gave up its place in the
 * queue left nothing behind and can run again (scripts/patient-migrate.ts).
 *
 * Usage: node migration-rollback.guard.mjs [migrationsDir]
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? join(here, "..", "..", "prisma", "migrations"));
const released = readFileSync(join(dir, "RELEASED"), "utf8").trim();
const folders = readdirSync(dir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
if (!folders.includes(released)) {
  console.error(`migration-rollback FAILED — RELEASED names «${released}», not a migration folder`);
  process.exit(1);
}

// An applied migration is never edited (its checksum is recorded), so the
// review of one lives beside RELEASED instead of in its own file.
const reviewedPath = join(dir, "ROLLBACK_REVIEWED.json");
const reviewed = existsSync(reviewedPath) ? JSON.parse(readFileSync(reviewedPath, "utf8")) : {};

const name = (raw) =>
  raw
    .replace(/"/g, "")
    .replace(/^public\./, "")
    .toLowerCase();
const newTables = new Set();
const newColumns = new Set();
const withDefault = new Set();
const findings = [];
const acknowledged = [];

function hazards(statement) {
  const found = [];
  const create = statement.match(/^create table (?:if not exists )?((?:"[^"]+"|[\w.]+))/i);
  if (create) newTables.add(name(create[1]));
  const drop = statement.match(/^drop table (?:if exists )?((?:"[^"]+"|[\w.]+))/i);
  if (drop && !newTables.has(name(drop[1]))) found.push(`drops table ${name(drop[1])}`);
  const alter = statement.match(/^alter table (?:only )?(?:if exists )?((?:"[^"]+"|[\w.]+))/i);
  if (!alter) return found;
  const table = name(alter[1]);
  const body = statement.slice(alter[0].length);
  for (const add of body.matchAll(/add column (?:if not exists )?((?:"[^"]+"|[\w.]+))([^,]*)/gi)) {
    const column = `${table}.${name(add[1])}`;
    const isNew = newTables.has(table);
    newColumns.add(column);
    if (/default/i.test(add[2])) withDefault.add(column);
    if (!isNew && /not null/i.test(add[2]) && !/default/i.test(add[2]))
      found.push(`adds NOT NULL ${column} with no DEFAULT`);
  }
  if (newTables.has(table)) return found;
  const known = (column) => !newColumns.has(`${table}.${name(column)}`);
  for (const m of body.matchAll(/alter column ((?:"[^"]+"|[\w.]+))\s+set default/gi))
    withDefault.add(`${table}.${name(m[1])}`);
  for (const m of body.matchAll(/drop column (?:if exists )?((?:"[^"]+"|[\w.]+))/gi))
    if (known(m[1])) found.push(`drops column ${table}.${name(m[1])}`);
  for (const m of body.matchAll(/rename column ((?:"[^"]+"|[\w.]+))/gi))
    if (known(m[1])) found.push(`renames column ${table}.${name(m[1])}`);
  if (/^\s*rename to /i.test(body)) found.push(`renames table ${table}`);
  for (const m of body.matchAll(/alter column ((?:"[^"]+"|[\w.]+))\s+(?:set data )?type\b/gi))
    if (known(m[1])) found.push(`changes the type of ${table}.${name(m[1])}`);
  // A column the old INSERT does not name is fine NOT NULL only with a DEFAULT.
  for (const m of body.matchAll(/alter column ((?:"[^"]+"|[\w.]+))\s+set not null/gi))
    if (known(m[1]) || !withDefault.has(`${table}.${name(m[1])}`))
      found.push(`makes ${table}.${name(m[1])} NOT NULL`);
  return found;
}

/** The last migration written before ق-461; the ones after it say how long they wait. */
const BEFORE_LIMITS = "20261231995200_q434_identity_answered_in_time";
const impatient = [];

for (const folder of folders.filter((f) => f > released)) {
  const file = join(dir, folder, "migration.sql");
  if (!existsSync(file)) continue;
  const raw = readFileSync(file, "utf8");
  const sql = raw.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  if (folder > BEFORE_LIMITS) {
    if (!/^\s*set lock_timeout = '[1-9]s';/i.test(sql))
      impatient.push(`${folder}: its first statement is not SET lock_timeout = '5s';`);
    if (/^\s*(begin|commit|end)\s*;/im.test(sql.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "")))
      impatient.push(`${folder}: it opens or ends a transaction of its own`);
  }
  const found = sql
    .split(/;\s*/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .flatMap(hazards);
  if (!found.length) continue;
  const note = raw.match(/^--\s*rollback:\s*(.+)$/im)?.[1].trim() ?? reviewed[folder];
  if (note) acknowledged.push({ folder, found, note });
  else findings.push({ folder, found });
}

if (impatient.length) {
  console.error("migration-rollback FAILED — a sale could wait behind these:");
  console.error(`  ${impatient.join("\n  ")}`);
  process.exit(1);
}
if (findings.length) {
  console.error("migration-rollback FAILED — the released code would break on these:");
  for (const f of findings) console.error(`  ${f.folder}: ${f.found.join("; ")}`);
  console.error(
    "Make the change additive (expand now, contract in a later release), or add a line\n" +
      "  -- rollback: <why the released code survives it>\nto that migration for review."
  );
  process.exit(1);
}
console.log(
  JSON.stringify(
    {
      suite: "migration-rollback",
      status: "passed",
      released,
      unreleased: folders.filter((f) => f > released).length,
      acknowledged,
    },
    null,
    2
  )
);
