/**
 * A short README in every module (review plan §9.2), generated so it cannot drift.
 *
 * For each `phase1-backend/src/modules/<id>/`: what it is for (one line, tools/units.mjs), its
 * routes (read from its route registrations), the tables it reads and writes (its Prisma calls
 * and the tables its raw SQL names), the suites that exercise it and how to run one, and where
 * a new feature goes. How a module is built in general: modules/README.md.
 *
 *   node tools/module-readmes.mjs           write them
 *   node tools/module-readmes.mjs --check   fail if one is stale or missing (CI)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { UNITS } from "./units.mjs";
import { testsByPart } from "./repo-facts.mjs";

const MODULES = "phase1-backend/src/modules";

// model name → table, from the schema
const schema = readFileSync("prisma/schema.prisma", "utf8");
const tableOf = new Map();
for (const match of schema.matchAll(/^model (\w+) \{[\s\S]*?^\s*@@map\("([^"]+)"\)/gm))
  tableOf.set(match[1][0].toLowerCase() + match[1].slice(1), match[2]);
const tables = new Set(tableOf.values());

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.name.endsWith(".ts")) yield full;
  }
}

const { testsOf } = testsByPart();
const ROUTE = /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]/g;
const PRISMA =
  /\b(?:prisma|tx|client|db)\.(\w+)\.(?:find|create|update|upsert|delete|count|aggregate|groupBy)/g;
const RAW = /\b(?:FROM|JOIN|INTO|UPDATE)\s+"?([a-z_]+)"?/g;

const problems = [];
let written = 0;
for (const id of readdirSync(MODULES, { withFileTypes: true }).filter((e) => e.isDirectory())) {
  const dir = `${MODULES}/${id.name}`;
  const purpose = UNITS[dir];
  if (!purpose) problems.push(`no line for ${dir} in tools/units.mjs`);
  const routes = new Set();
  const used = new Set();
  const files = [...walk(dir)].sort();
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(ROUTE)) routes.add(`${match[1].toUpperCase()} ${match[2]}`);
    for (const match of text.matchAll(PRISMA))
      if (tableOf.has(match[1])) used.add(tableOf.get(match[1]));
    for (const match of text.matchAll(RAW)) if (tables.has(match[1])) used.add(match[1]);
  }
  const tests = [...(testsOf.get(`modules/${id.name}`) ?? [])].sort();
  const top = files.map((file) => file.slice(dir.length + 1)).filter((file) => !file.includes("/"));
  const text = [
    `# \`${id.name}\``,
    "",
    "<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->",
    "",
    `${purpose ?? "—"}.`,
    "",
    "كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). " +
      "أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).",
    "",
    `## المسارات (${routes.size})`,
    "",
    ...(routes.size
      ? [...routes]
          .sort((a, b) => a.split(" ")[1].localeCompare(b.split(" ")[1]))
          .map((route) => `- \`${route}\``)
      : ["—"]),
    "",
    `## الجداول (${used.size})`,
    "",
    used.size
      ? [...used]
          .sort()
          .map((table) => `\`${table}\``)
          .join("، ")
      : "—",
    "",
    "## الاختبارات",
    "",
    tests.length ? tests.map((name) => `\`pnpm ${name}\``).join("، ") : "—",
    "",
    "واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.",
    "",
    "## أين تُضاف ميزة",
    "",
    "- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`" +
      `${top.includes("schema.ts") ? "" : " (لا ملفّ له بعد)"}.`,
    `- منطقه: ملفّ \`*.service.ts\` في أعلى الوحدة — ${
      top
        .filter((f) => f.endsWith(".service.ts"))
        .map((f) => `\`${f}\``)
        .join("، ") || "لا ملفّ بعد"
    }. وحدةٌ أخرى تصل إليه من هنا فقط (\`pnpm deps:guard\`).`,
    "- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).",
    "",
  ].join("\n");
  const out = `${dir}/README.md`;
  if (process.argv.includes("--check")) {
    if (!existsSync(out) || readFileSync(out, "utf8") !== text)
      problems.push(`${out} is stale or missing — run node tools/module-readmes.mjs`);
  } else {
    writeFileSync(out, text);
    written += 1;
  }
}
if (problems.length) {
  console.error(`✗ module READMEs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "module-readmes", status: "passed", written }));
