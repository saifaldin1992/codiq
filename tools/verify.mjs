/**
 * `pnpm verify` (review plan §9.7) — the fast checks, in one command that explains itself.
 *
 * Runs the type checks, the linter, the ratchets, and every guard and unit test that needs no
 * database (a test that imports `test-database-guard` needs one, and runs in CI or by its own
 * script). Prints, in Arabic, what failed and where to start — the first lines of its output —
 * and exits non-zero if anything did. The suites that need PostgreSQL and the browser are CI's:
 * docs/DEBUGGING.md §٤ runs one alone.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;

/** The named steps first, with what a failure in each one usually means. */
const STEPS = [
  ["فحص أنواع الواجهة", "check", "خطأ نوع في client/ — السطر الأوّل يسمّي الملفّ والسطر"],
  ["فحص أنواع الخادم", "phase1:typecheck", "خطأ نوع في phase1-backend/ — السطر الأوّل يسمّيه"],
  ["المدقّق", "lint:ratchet", "قاعدة ESLint زادت أو خطأ جديد — شغّل npx eslint على الملفّ المذكور"],
  ["شكل الكود", "shape:guard", "سطر فوق ١٠٠ حرف أو ملفّ أو دالّة كبرت — قسّمها، لا ترفع السقف"],
  ["الكود غير المستعمل", "unused:guard", "تصدير أو ملفّ لا يستعمله شيء — احذفه أو استعمله"],
  ["الكود المكرّر", "duplicates:guard", "كتلة منسوخة جديدة — وحّدها في مكان واحد"],
  ["خريطة الكود", "code:map:check", "مجلّد بلا سطر أو خريطة قديمة — pnpm code:map ثمّ أضف السطر"],
  ["دليل تتبّع الأخطاء", "debug:index:check", "رمز خطأ جديد أو اختبار جديد — pnpm debug:index"],
  [
    "أدلّة الوحدات",
    "module:readmes:check",
    "مسار أو جدول أو اختبار جديد في وحدة — pnpm module:readmes",
  ],
];

/** Every other guard and unit test a script runs, unless it needs a database. */
const needsDatabase = (file) => {
  try {
    return readFileSync(file, "utf8").includes("test-database-guard");
  } catch {
    return true;
  }
};
const named = new Set(STEPS.map(([, script]) => script));
for (const [name, command] of Object.entries(scripts).sort(([a], [b]) => a.localeCompare(b))) {
  const file = /phase1-backend\/tests\/[\w.-]+\.(?:guard|unit)\.mjs/.exec(command)?.[0];
  if (!file || named.has(name) || command.includes("pnpm build") || needsDatabase(file)) continue;
  named.add(name);
  STEPS.push([`حارس ${name}`, name, `اقرأ رأس ${file}: يقول القاعدة وسببها`]);
}

// A guard that loads the Prisma client needs a connection string to load it, never to connect:
// a placeholder, unless one is set (the tests that do connect are not run here).
// CI's own defaults first (the workflow's top-level `env:` — test values, never secrets), so
// a guard that reads one at load behaves here as it does there.
const workflowEnv = {};
const workflow = readFileSync(".github/workflows/ci.yml", "utf8").split("\n");
const inTopEnv = (line) => /^( {2}|\s*$)/.test(line ?? "x");
for (let i = workflow.indexOf("env:") + 1; i > 0 && inTopEnv(workflow[i]); i += 1) {
  const pair = /^ {2}([A-Z][A-Z0-9_]*):\s*"?([^"]*)"?\s*$/.exec(workflow[i]);
  if (pair) workflowEnv[pair[1]] = pair[2];
}
const env = {
  ...workflowEnv,
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://verify@localhost:5432/never-connected",
};
const failed = [];
for (const [label, script] of STEPS) {
  if (!scripts[script]) {
    failed.push({ label, script, hint: "السكربت غير موجود في package.json", output: "" });
    continue;
  }
  const started = Date.now();
  const run = spawnSync("pnpm", ["-s", script], { encoding: "utf8", shell: false, env });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const ok = run.status === 0;
  process.stdout.write(`${ok ? "✓" : "✗"} ${label} (${seconds} ث)\n`);
  if (!ok)
    failed.push({
      label,
      script,
      output: `${run.stdout}\n${run.stderr}`,
      hint: STEPS.find(([l]) => l === label)[2],
    });
}

if (!failed.length) {
  console.log(`\nكلّه نجح (${STEPS.length} فحصاً). ما يحتاج قاعدة بيانات أو متصفّحاً يشغّله CI.`);
  process.exit(0);
}
console.log(`\nفشل ${failed.length} من ${STEPS.length}:\n`);
for (const { label, script, hint, output } of failed) {
  const lines = output
    .split("\n")
    .filter((line) => /✗|Error|error|Assertion|fail|FAIL/.test(line) && !/^\s+at /.test(line))
    .slice(0, 4);
  console.log(`✗ ${label} — pnpm ${script}\n  ابدأ من: ${hint}`);
  for (const line of lines) console.log(`  │ ${line.trim().slice(0, 160)}`);
  console.log("");
}
process.exit(1);
