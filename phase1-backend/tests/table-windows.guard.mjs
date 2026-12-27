/**
 * ق-547 — every table that only grows has a date to go, or a written reason to stay.
 *
 * A row nobody edits is a record of something that happened: a visit, a code, a sign-in. Such a
 * table is recognised by its shape in `schema.prisma` — it has a date and no `updated_at` — and
 * is then one of three: swept (`services/retention*.ts`), cleaned where it is written (the file
 * named, and it does delete), or kept, with the reason, in `table-windows.map.json`.
 *
 * Run: pnpm windows:guard
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TESTS = fileURLToPath(new URL(".", import.meta.url));
const read = (file) => readFileSync(path.join(TESTS, "..", "..", file), "utf8");
const map = JSON.parse(read("phase1-backend/tests/table-windows.map.json"));
const failures = [];

const growing = new Map();
for (const [, model, body] of read("prisma/schema.prisma").matchAll(
  /\nmodel (\w+) \{([\s\S]*?)\n\}/g
)) {
  const table = /@@map\("(\w+)"\)/.exec(body)?.[1] ?? model;
  if (/^\s+\w+\s+DateTime/m.test(body) && !body.includes('"updated_at"'))
    growing.set(table, model[0].toLowerCase() + model.slice(1));
}

const services = ["retention-job", "retention-personal", "retention-counts"]
  .map((name) => read(`phase1-backend/src/services/${name}.ts`))
  .join("\n");
const sessions = /SESSION_TABLES = \[([^\]]*)\]/.exec(services)?.[1] ?? "";
const swept = [
  ...[...services.matchAll(/(?:table: |olderThan\()"(\w+)/g)].map((match) => match[1]),
  ...[...sessions.matchAll(/"(\w+)"/g)].map((match) => match[1]),
];
const kept = Object.values(map.kept).flat();
const cleaned = Object.entries(map.cleanedWhereWritten);

const never = /NEVER_AUTO_DELETED = \[([^\]]*)\]/.exec(
  read("phase1-backend/src/services/retention.ts")
)[1];
for (const [, table] of never.matchAll(/"(\w+)"/g)) {
  if (swept.includes(table)) failures.push(`${table}: must never be swept (retention.ts)`);
  if (!kept.includes(table)) failures.push(`${table}: is never swept, and is not among the kept`);
}

const placed = [...new Set(swept), ...kept, ...cleaned.map(([table]) => table)];
for (const table of growing.keys())
  if (!placed.includes(table))
    failures.push(`${table}: only grows — give it a window in retention.ts, or a reason to stay`);
for (const table of new Set(placed)) {
  if (placed.indexOf(table) !== placed.lastIndexOf(table)) failures.push(`${table}: placed twice`);
  if (!growing.has(table) && !swept.includes(table)) failures.push(`${table}: no such table now`);
}
for (const [table, file] of cleaned)
  if (
    !read(`phase1-backend/src/${file}`)
      .replace(/\s+/g, "")
      .includes(`${growing.get(table)}.deleteMany(`)
  )
    failures.push(`${table}: ${file} no longer deletes from it`);

if (failures.length) {
  console.error(`ق-547: a table that grows for ever (tests/table-windows.map.json):`);
  for (const line of failures) console.error(`  - ${line}`);
  process.exit(1);
}
const counts = { growing: growing.size, swept: new Set(swept).size, kept: kept.length };
console.log(JSON.stringify({ suite: "table-windows", status: "passed", ...counts }));
