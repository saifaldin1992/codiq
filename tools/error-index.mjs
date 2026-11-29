/**
 * The debugging guide (review plan §9.4) — `docs/DEBUGGING.md`, its tables generated.
 *
 * The route from what a person sees to the line that said it is written by hand below; the
 * two tables that would drift are read from the code: every error code with its statuses, its
 * message and the files that answer it (from the catalogue the API document gathers), and, for
 * each part of the server, the test suites that exercise it and how to run one alone.
 *
 *   node tools/error-index.mjs           write docs/DEBUGGING.md
 *   node tools/error-index.mjs --check   fail if it is stale (CI)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = "docs/DEBUGGING.md";
const SRC = "phase1-backend/src";
const TESTS = "phase1-backend/tests";

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(ts|mjs)$/.test(entry.name)) yield full;
  }
}

// ── the codes ──────────────────────────────────────────────────────────────────────────────
const catalogue = JSON.parse(readFileSync("docs/openapi.json", "utf8"))["x-codiq-error-catalogue"];
const sources = [...walk(SRC)]
  .filter((file) => !file.endsWith("openapi.document.ts"))
  .map((file) => [file, readFileSync(file, "utf8")]);
const sitesOf = (code) =>
  sources
    .filter(([, text]) => text.includes(`"${code}"`))
    .map(([file]) => file.slice(SRC.length + 1));
const cell = (text) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
const codeRows = Object.entries(catalogue)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([code, entry]) => {
    const sites = sitesOf(code);
    const where =
      sites.length > 3
        ? `${sites.slice(0, 3).join("، ")} و${sites.length - 3} غيرها`
        : sites.join("، ");
    const message = cell(entry.messages[0] ?? "—");
    return `| \`${code}\` | ${entry.statuses.join("، ")} | ${message} | ${where || "—"} |`;
  });

// ── the tests of each part ─────────────────────────────────────────────────────────────────
const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;
const scriptOf = new Map();
for (const [name, command] of Object.entries(scripts))
  for (const match of command.matchAll(/phase1-backend\/tests\/([\w.-]+\.(?:mjs|ts))/g))
    if (!scriptOf.has(match[1])) scriptOf.set(match[1], name);
const PARTS = [
  ...readdirSync(`${SRC}/modules`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `modules/${entry.name}`),
  ...readdirSync(`${SRC}/services`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `services/${entry.name}`),
  "auth",
  "notifications",
].sort();
const IMPORT = /(?:from|import\()\s*["'](\.\.\/src\/[^"']+)["']/g;
const testsOf = new Map(PARTS.map((part) => [part, new Set()]));
for (const file of readdirSync(TESTS).filter((name) => /\.(mjs|ts)$/.test(name))) {
  const script = scriptOf.get(file);
  if (!script) continue;
  const text = readFileSync(`${TESTS}/${file}`, "utf8");
  for (const match of text.matchAll(IMPORT)) {
    const target = match[1].slice("../src/".length);
    const part = PARTS.filter(
      (p) => target === p || target.startsWith(`${p}/`) || target.startsWith(`${p}.`)
    ).sort((a, b) => b.length - a.length)[0];
    if (part) testsOf.get(part).add(script);
  }
  // a module's own suites are named after it (market-cart.integration.mjs → its routes over HTTP)
  const named = /^market-([a-z]+)/.exec(file);
  if (named && testsOf.has(`modules/market-${named[1]}`))
    testsOf.get(`modules/market-${named[1]}`).add(script);
}
// Parts whose suites reach them over HTTP only, without importing them — named by hand.
const OVER_HTTP = {
  "modules/market-geo": ["market:foundation", "market:map"],
  "services/delivery": ["delivery:test", "md1:test"],
  "services/orders": ["phase20b3:test", "order:export"],
  "services/storage": ["image:atomic", "market:reels", "market:support"],
};
for (const [part, names] of Object.entries(OVER_HTTP))
  for (const name of names) {
    if (!scripts[name]) throw new Error(`OVER_HTTP names a script that is gone: ${name}`);
    testsOf.get(part).add(name);
  }
const testRows = PARTS.map((part) => {
  const list = [...testsOf.get(part)].sort();
  const run = list.length ? list.map((name) => `\`pnpm ${name}\``).join("، ") : "—";
  return `| \`${part}\` | ${run} |`;
});

const text = `# من رسالة الخطأ إلى السطر المسؤول

<!-- مولَّد: node tools/error-index.mjs — النصّ في الأداة، والجدولان من الكود. لا يُحرَّر باليد. -->

أين كلّ شيء: [CODE_MAP.md](CODE_MAP.md). كيف يعمل: [ARCHITECTURE.md](ARCHITECTURE.md).

## ١. ما يراه الشخص، وما يحمله الردّ

كلّ خطأ يصل بمغلّف واحد:

\`\`\`json
{ "error": { "code": "ORDER_NOT_FOUND", "message": "…بالعربيّ…", "requestId": "9f2c4a1b7d3e8056" } }
\`\`\`

- **\`code\`** هو العقد: الواجهة والترجمة تبنيان عليه، لا على نصّ الرسالة. رمزٌ واحد لمعنى واحد
  (\`pnpm error:codes\`).
- **\`requestId\`** يولّده الخادم لكلّ طلب (لا يقبله من الخارج)، ويعود أيضاً في الترويسة
  \`x-request-id\` — حتّى لردّ ناجح.
- الشاشات لا تعرض \`requestId\` للمستخدم اليوم: يُقرأ من أدوات المتصفّح (الشبكة ← الطلب ←
  الترويسات أو جسم الردّ).

## ٢. من \`requestId\` إلى السجلّ

الخادم يكتب سطر JSON واحداً لكلّ حدث على stdout (\`phase1-backend/src/logging/logger.ts\`):

\`\`\`json
{"level":"error","message":"request.failed","requestId":"9f2c4a1b7d3e8056","ctx":{"route":"…"}}
\`\`\`

ابحث في سجلّ الاستضافة عن \`requestId\` نفسه: كلّ سطر لذلك الطلب يحمله، ومعه المسار. الأرقام
والبريد والرموز السرّيّة مُخفاة قبل الكتابة (\`logging/redact.ts\`). خطأ ٥٠٠ \`INTERNAL_ERROR\`
يُكتب دائماً بسطر \`error\`؛ الأخطاء المتوقَّعة (٤xx) لا تُكتب سطراً لكلّ منها.

## ٣. من الرمز إلى الملفّ

الجدول في آخر هذه الصفحة: لكلّ رمز حالته ورسالته والملفّات التي ترميه. افتح الملفّ وابحث عن
الرمز بين علامتي تنصيص. رمزٌ لا تجده هنا يأتي من مكتبة أو من الوسائط (\`http/errors.ts\`).

## ٤. أثبت الخطأ باختبار، وشغّله وحده

اختبار يفشل قبل الإصلاح وينجح بعده (قاعدة المراجعة). لكلّ جزء من الخادم الاختبارات التي تستورده
أو تحمل اسمه؛ واحدٌ منها يُشغَّل وحده:

\`\`\`bash
service postgresql start                       # قاعدة الاختبار محلّيّاً
export CODIQ_TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/codiq_ci_test
pnpm phase1:db:migrate                         # الهجرات على قاعدة فارغة
pnpm market:cart                               # اختبار واحد
\`\`\`

الحرّاس (\`*.guard.mjs\`) لا تحتاج قاعدة. \`pnpm verify\` يشغّل السريع منها كلّه.

| الجزء | الاختبارات |
|---|---|
${testRows.join("\n")}

## ٥. فهرس رموز الأخطاء (${codeRows.length})

| الرمز | الحالة | الرسالة | أين يُرمى (تحت \`phase1-backend/src\`) |
|---|---|---|---|
${codeRows.join("\n")}
`;

if (process.argv.includes("--check")) {
  const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  if (current !== text) {
    console.error(`✗ ${OUT} is stale — run node tools/error-index.mjs and commit it`);
    process.exit(1);
  }
  console.log(JSON.stringify({ suite: "error-index", status: "passed", codes: codeRows.length }));
} else {
  writeFileSync(OUT, text);
  console.log(JSON.stringify({ written: OUT, codes: codeRows.length, parts: PARTS.length }));
}
void path;
