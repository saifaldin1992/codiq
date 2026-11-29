/**
 * The code map (review plan §9.1) — `docs/CODE_MAP.md`, generated so it cannot drift.
 *
 * What a folder is FOR is written by hand, once, below. Everything else is read from the
 * code: how many files and lines it holds, which folders it imports, which import it. A
 * folder with code in it and no line here fails `--check`, so a new folder cannot enter the
 * repository unexplained; a line for a folder that is gone fails too.
 *
 *   node tools/code-map.mjs           write docs/CODE_MAP.md
 *   node tools/code-map.mjs --check   fail if it is stale (CI)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { UNITS } from "./units.mjs";

const OUT = "docs/CODE_MAP.md";

const EXT = /\.(ts|tsx|mjs|js|sql|prisma)$/;
function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) yield* walk(full);
    else if (EXT.test(entry.name)) yield full;
  }
}
const files = Object.keys(UNITS)
  .filter(
    (unit) => !Object.keys(UNITS).some((other) => other !== unit && unit.startsWith(`${other}/`))
  )
  .filter((root) => existsSync(root))
  .flatMap((root) => [...walk(root)]);
const unitOf = (file) =>
  Object.keys(UNITS)
    .filter((unit) => file === unit || file.startsWith(`${unit}/`))
    .sort((a, b) => b.length - a.length)[0];

const SPECIFIER = /(?:import|export)[^'"]*?from\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/gm;
function target(from, specifier) {
  if (specifier.startsWith("."))
    return path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
  if (specifier.startsWith("@/")) return `client/src/${specifier.slice(2)}`;
  if (specifier.startsWith("@shared/")) return `shared/${specifier.slice(8)}`;
  return null;
}

const stats = new Map(
  Object.keys(UNITS).map((unit) => [
    unit,
    { files: 0, lines: 0, uses: new Set(), usedBy: new Set() },
  ])
);
const problems = [];
for (const file of files) {
  const unit = unitOf(file);
  const source = readFileSync(file, "utf8");
  const row = stats.get(unit);
  row.files += 1;
  row.lines += source.split("\n").filter((line) => line.trim()).length;
  if (!/\.(ts|tsx|mjs|js)$/.test(file)) continue;
  for (const match of source.matchAll(SPECIFIER)) {
    const to = target(file, match[1] ?? match[2]);
    const other = to && unitOf(to);
    if (other && other !== unit) {
      row.uses.add(other);
      stats.get(other).usedBy.add(unit);
    }
  }
}
for (const [unit, row] of stats)
  if (row.files === 0) problems.push(`described but empty or gone: ${unit}`);
// Every folder directly under these must have its own line; a folder deeper than that (a
// screen split into files, a service split by job) is part of its parent.
const MAPPED_LEVELS = [
  "client/src",
  "phase1-backend/src",
  "phase1-backend/src/services",
  "phase1-backend/src/modules",
  "phase1-backend/src/http",
];
for (const file of files) {
  const level = MAPPED_LEVELS.find(
    (root) =>
      path.posix.dirname(file).startsWith(`${root}/`) &&
      !MAPPED_LEVELS.some(
        (deeper) =>
          deeper !== root &&
          deeper.startsWith(`${root}/`) &&
          path.posix.dirname(file).startsWith(`${deeper}/`)
      )
  );
  if (!level) continue;
  const folder = `${level}/${
    path.posix
      .dirname(file)
      .slice(level.length + 1)
      .split("/")[0]
  }`;
  if (!UNITS[folder]) problems.push(`a folder with no line in tools/code-map.mjs: ${folder}`);
}

const name = (unit) => `\`${unit}\``;
const list = (set) =>
  [...set]
    .sort()
    .map((unit) => unit.replace(/^(phase1-backend\/src|client\/src)\//, ""))
    .join("، ") || "—";
const section = (title, test) => {
  const rows = [...stats].filter(([unit]) => test(unit)).sort(([a], [b]) => a.localeCompare(b));
  return [
    `## ${title}`,
    "",
    "| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |",
    "|---|---|---|---|---|---|",
    ...rows.map(
      ([unit, row]) =>
        `| ${[name(unit), UNITS[unit], row.files, row.lines, list(row.uses), list(row.usedBy)].join(
          " | "
        )} |`
    ),
    "",
  ].join("\n");
};

const text = [
  "# خريطة الكود",
  "",
  [
    "<!-- مولَّد: node tools/code-map.mjs — لا يُحرَّر باليد. «لماذا هو» يُكتب في ",
    "الأداة؛ الباقي يُقرأ من الكود. -->",
  ].join(""),
  "",
  [
    "أين كلّ شيء، ومن يعتمد على من. كيف يعمل النظام: ",
    "[ARCHITECTURE.md](ARCHITECTURE.md). كيف تضيف وحدة: ",
    "[`phase1-backend/src/modules/README.md`](../phase1-backend/src/modules/README.md). ",
    "من رسالة خطأ إلى السطر: [DEBUGGING.md](DEBUGGING.md).",
  ].join(""),
  "",
  [
    "**قواعد الاعتماد** (يفرضها `pnpm deps:guard`): الواجهة والخادم لا يستورد ",
    "أحدهما الآخر؛ `shared/` لأيٍّ منهما؛ الخدمات لا تستورد المسارات ولا الوحدات؛ ",
    "والوحدة لا تصل إلى أخرى إلّا عبر ملفّاتها العليا.",
  ].join(""),
  "",
  "«الأسطر» بلا الفارغة. «يستورد من» و«يستورده»: المجلّدات المجاورة في هذا الجدول.",
  "",
  section("الواجهة", (unit) => unit.startsWith("client/")),
  section(
    "الخادم",
    (unit) =>
      unit.startsWith("phase1-backend/src") &&
      !unit.includes("/modules/") &&
      !unit.includes("/services/")
  ),
  section("خدمات الخادم", (unit) => unit.startsWith("phase1-backend/src/services")),
  section("الوحدات", (unit) => unit.startsWith("phase1-backend/src/modules")),
  section(
    "حول البرنامجين",
    (unit) => !unit.startsWith("client/") && !unit.startsWith("phase1-backend/src")
  ),
].join("\n");

if (problems.length) {
  console.error(
    "✗ the code map has no line for what is in the repository:\n  " +
      [...new Set(problems)].join("\n  ")
  );
  process.exit(1);
}
if (process.argv.includes("--check")) {
  const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (current !== text) {
    console.error(`✗ ${OUT} is stale — run node tools/code-map.mjs and commit it`);
    process.exit(1);
  }
  console.log(JSON.stringify({ suite: "code-map", status: "passed", units: stats.size }));
} else {
  writeFileSync(OUT, text);
  console.log(JSON.stringify({ written: OUT, units: stats.size, files: files.length }));
}
