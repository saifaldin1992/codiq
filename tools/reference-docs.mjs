/**
 * المرحلة 26 — the two references a new developer asks for first, generated so they
 * cannot drift: who may do what (`docs/reference/PERMISSIONS.md`) and what the
 * database holds (`docs/reference/DATABASE.md`).
 *
 * Both are READ from the source, not imported: the permission files pull in the
 * database client, and a docs check must not need a database. The parser is small
 * on purpose — it understands `export const X = [ "a", "b" ] as const;` and a role
 * matrix whose rows are string lists or the name of such a list — and it FAILS
 * when a list it was told to read is missing, so a rename cannot silently empty a
 * table.
 *
 *   node tools/reference-docs.mjs           write both files
 *   node tools/reference-docs.mjs --check   fail if either is stale (CI)
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";

const AUTH = "phase1-backend/src/auth";
const SCHEMA = "prisma/schema.prisma";
const OUT_PERMISSIONS = "docs/reference/PERMISSIONS.md";
const OUT_DATABASE = "docs/reference/DATABASE.md";

const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
const strings = (text) => [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1]);

/** The body between the `=` of `const <name>` and its closing bracket. */
function bodyOf(source, name, open, close) {
  const start = source.indexOf(`const ${name}`);
  if (start < 0)
    throw new Error(`reference-docs: ${name} not found — update tools/reference-docs.mjs`);
  const from = source.indexOf(open, source.indexOf("=", start));
  let depth = 0;
  for (let index = from; index < source.length; index += 1) {
    if (source[index] === open) depth += 1;
    if (source[index] === close) depth -= 1;
    if (depth === 0) return source.slice(from + 1, index);
  }
  throw new Error(`reference-docs: ${name} is not closed`);
}

function readList(file, name) {
  // ق-364: a list both programs read lives in shared/; `file` may name it from the repo root.
  const at = file.startsWith("shared/") ? file : `${AUTH}/${file}`;
  const source = stripComments(readFileSync(at, "utf8"));
  const list = strings(bodyOf(source, name, "[", "]"));
  if (!list.length) throw new Error(`reference-docs: ${name} in ${file} is empty`);
  return list;
}

/** `NAME = LIST.filter((code) => code !== "x")` → the list without x. */
function allBut(list, file, name) {
  const source = readFileSync(`${AUTH}/${file}`, "utf8");
  const [, after = ""] = source.split(`${name} = PERMISSION_CODES.filter((code) => code !== "`);
  const left = after.split('"')[0];
  if (!list.includes(left)) throw new Error(`reference-docs: ${name} is not read`);
  return list.filter((code) => code !== left);
}

/** `{ role: ["a", "b"], other: SOME_LIST }` → Map(role → codes). */
function readMatrix(file, name, lists) {
  const source = stripComments(readFileSync(`${AUTH}/${file}`, "utf8"));
  const body = bodyOf(source, name, "{", "}").replace(/^[^=]*=\s*\{/, "");
  const rows = new Map();
  for (const match of body.matchAll(/(\w+):\s*(\[[^\]]*\]|\w+)/g)) {
    const [, role, value] = match;
    if (value.startsWith("[")) rows.set(role, strings(value));
    else if (lists[value]) rows.set(role, lists[value]);
    else throw new Error(`reference-docs: ${name}.${role} names ${value}, not a known list`);
  }
  if (!rows.size) throw new Error(`reference-docs: ${name} in ${file} has no rows`);
  return rows;
}

function matrixTable(codes, matrix) {
  const roles = [...matrix.keys()];
  const head = `| الصلاحيّة | ${roles.map((role) => `\`${role}\``).join(" | ")} |`;
  const rule = `|---|${roles.map(() => ":-:").join("|")}|`;
  const rows = codes.map(
    (code) =>
      `| \`${code}\` | ${roles.map((role) => (matrix.get(role).includes(code) ? "✓" : "")).join(" | ")} |`
  );
  return [head, rule, ...rows].join("\n");
}

function permissionsDoc() {
  const store = readList("staff-permissions.ts", "PERMISSION_CODES");
  const storeMatrix = readMatrix("staff-permissions.ts", "ROLE_PERMISSION_MATRIX", {
    PERMISSION_CODES: store,
    MANAGER_CODES: allBut(store, "staff-permissions.ts", "MANAGER_CODES"),
  });
  const keyLimit = store.indexOf("customers.manage");
  const platform = readList("shared/platform/permission-codes.ts", "PLATFORM_PERMISSION_CODES");
  const platformMatrix = readMatrix("platform-permissions.ts", "PLATFORM_ROLE_MATRIX", {
    PLATFORM_PERMISSION_CODES: platform,
  });
  const merchant = readList("merchant-membership.ts", "MERCHANT_PERMISSION_CODES");
  const merchantMatrix = readMatrix("merchant-membership.ts", "MERCHANT_ROLE_MATRIX", {
    MERCHANT_PERMISSION_CODES: merchant,
  });
  return `# الصلاحيّات — مرجع مولَّد

> مولَّد من الشيفرة بـ \`node tools/reference-docs.mjs\`؛ لا تحرّره باليد.
> \`--check\` في CI يفشل إن تأخّر.

ثلاث طبقات، ولكلّ طبقة قائمة رموز ومصفوفة أدوار. الخادم يقرأ الدور والاستثناءات من القاعدة في كلّ
طلب حسّاس، ولا يثق بدورٍ أو صلاحيّة تأتي في جسم الطلب. صاحب المتجر وصاحب المنصّة يملكان كلّ شيء
في نطاقهما ولا يظهران في المصفوفات. الاستثناءات الفرديّة (منح أو سحب رمز لعضو بعينه) تُدار من شاشة
الفريق، والجدول هنا هو ما يحمله الدور قبلها.

## ١. موظّفو المتجر — عدد الرموز: ${store.length}

المصدر: [\`staff-permissions.ts\`](../../${AUTH}/staff-permissions.ts).

${matrixTable(store, storeMatrix)}

**مفاتيح API (ق-323):** المفتاح يحمل من هذه الرموز ما قبل \`customers.manage\` فقط
(عددها ${keyLimit}):
${store
  .slice(0, keyLimit)
  .map((code) => `\`${code}\``)
  .join("، ")}.

## ٢. فريق التاجر عبر متاجره — عدد الرموز: ${merchant.length}

المصدر: [\`merchant-membership.ts\`](../../${AUTH}/merchant-membership.ts). دور \`manager\` يُسقِط
أيضاً صلاحيّات المتجر كاملةً على كلّ متجر للتاجر.

${matrixTable(merchant, merchantMatrix)}

## ٣. فريق المنصّة — عدد الرموز: ${platform.length}

المصدر: [\`platform-permissions.ts\`](../../${AUTH}/platform-permissions.ts). ما لا رمز له (نِسَب
العمولة، أرشفة الباقات، فريق المنصّة نفسه، توثيق المتاجر) لصاحب المنصّة وحده.

${matrixTable(platform, platformMatrix)}
`;
}

/** Every `model X { … }` with its doc comment, table, fields and the models it points at. */
function readModels() {
  const lines = readFileSync(SCHEMA, "utf8").split("\n");
  const names = new Set(lines.map((line) => line.match(/^model (\w+) \{/)?.[1]).filter(Boolean));
  const models = [];
  let doc = [];
  let current = null;
  for (const line of lines) {
    const opening = line.match(/^model (\w+) \{/);
    if (line.startsWith("///")) doc.push(line.slice(3).trim());
    else if (opening) {
      current = { name: opening[1], doc: doc.join(" "), table: opening[1], fields: 0 };
      Object.assign(current, { refs: new Set(), scoped: false });
      doc = [];
    } else if (current && line.startsWith("}")) {
      models.push(current);
      current = null;
    } else if (current) {
      const map = line.match(/@@map\("([^"]+)"\)/);
      if (map) current.table = map[1];
      const field = line.match(/^\s+(\w+)\s+(\w+)/);
      if (field && !line.trim().startsWith("@@") && !line.trim().startsWith("//")) {
        if (names.has(field[2])) {
          if (line.includes("fields:")) current.refs.add(field[2]);
        } else current.fields += 1;
        if (field[1] === "storeId") current.scoped = true;
      }
    } else if (!line.trim()) doc = [];
  }
  return models.sort((a, b) => a.table.localeCompare(b.table));
}

function databaseDoc() {
  const models = readModels();
  const scoped = models.filter((model) => model.scoped).length;
  const rows = models.map((model) => {
    const refs = [...model.refs]
      .sort()
      .map((ref) => `\`${ref}\``)
      .join("، ");
    const note = model.doc.length > 160 ? `${model.doc.slice(0, 157)}…` : model.doc;
    const code = (text) => `\`${text}\``;
    const cells = [code(model.table), code(model.name), model.fields, model.scoped ? "✓" : ""];
    return `| ${[...cells, refs, note.replace(/\|/g, "\\|")].join(" | ")} |`;
  });
  return `# قاعدة البيانات — مرجع مولَّد

> مولَّد من [\`prisma/schema.prisma\`](../../${SCHEMA}) بـ \`node tools/reference-docs.mjs\`؛
> لا تحرّره باليد. \`--check\` في CI يفشل إن تأخّر.

**${models.length} جدولاً**، منها **${scoped}** تحمل \`storeId\` — أي أنّ كلّ صفّ فيها لمتجرٍ واحد،
وكلّ استعلام عليها يجب أن يحمل المتجر (العزل بين المتاجر، ADR-007، ويختبره \`isolation\`).

- **التغيير:** هجرة جديدة في \`prisma/migrations/\` — لا تُعدَّل هجرة طُبِّقت (بصمتها مسجّلة)،
  وما يكسر الإصدار السابق يوقفه \`rollback:guard\` ([قائمة الإطلاق](../LAUNCH_CHECKLIST.md)).
- **القيود:** كثيرٌ من القواعد (CHECK، المشغّلات، الفهارس الجزئيّة) في SQL الهجرات
  لا في هذا الملفّ — ابحث باسم الجدول في \`prisma/migrations\`.
- **الحقول** عدد الحقول العاديّة؛ «يشير إلى» الجداول التي يحمل هذا الجدول مفتاحها
  (المفاتيح الأجنبيّة).

| الجدول | النموذج | الحقول | للمتجر | يشير إلى | ملاحظة المخطّط |
|---|---|--:|:-:|---|---|
${rows.join("\n")}
`;
}

const outputs = [
  [OUT_PERMISSIONS, permissionsDoc()],
  [OUT_DATABASE, databaseDoc()],
];
if (process.argv.includes("--check")) {
  const current = (file, text) => existsSync(file) && readFileSync(file, "utf8") === text;
  const stale = outputs.filter(([file, text]) => !current(file, text));
  if (stale.length) {
    console.error(`reference docs are stale: ${stale.map(([file]) => file).join(", ")}`);
    console.error("run: node tools/reference-docs.mjs");
    process.exit(1);
  }
  console.log("reference docs are current");
} else {
  mkdirSync("docs/reference", { recursive: true });
  for (const [file, text] of outputs) writeFileSync(file, text);
  console.log(`wrote ${outputs.map(([file]) => file).join(", ")}`);
}
