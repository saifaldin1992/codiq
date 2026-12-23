/**
 * G-10 — each surface loads its own words. The first page carries the shared ones (i18n/index.ts);
 * the dashboards, the owner's screens, the storefront, the market and the till each bring theirs
 * (i18n/for-*.ts) with their code. This guard walks the client's imports from every page the first
 * one opens and refuses:
 *   1. a word a screen can ask for that neither the shared table nor the page's own brings;
 *   2. a word asked for while a module loads (outside any function) that is not a shared one;
 *   3. a word file a page brings and no screen of it uses, and a word no screen asks for;
 *   4. the whole table (i18n/ar.ts) imported by the running client: it is for types and tests.
 * Run: pnpm words:guard
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const client = path.join(repo, "client/src");
const words = path.join(client, "i18n");
const short = (file) => path.relative(client, file);
const problems = [];

/** The file an import names, or null for a package. */
function locate(from, name) {
  const base = name.startsWith("@/")
    ? path.join(client, name.slice(2))
    : name.startsWith("@shared/")
      ? path.join(repo, "shared", name.slice(8))
      : name.startsWith(".")
        ? path.resolve(path.dirname(from), name)
        : null;
  if (!base) return null;
  const tries = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((end) => base + end);
  return tries.find((file) => existsSync(file) && statSync(file).isFile()) ?? null;
}

const onlyTypes = (clause) =>
  clause?.isTypeOnly ||
  (clause?.namedBindings?.elements?.length > 0 &&
    !clause.name &&
    clause.namedBindings.elements.every((item) => item.isTypeOnly));

const seen = new Map();
/** What one module imports now and later, and the words it can ask for. */
function read(file) {
  if (seen.has(file)) return seen.get(file);
  const facts = { now: [], later: [], literals: new Set(), heads: [], asked: new Set(), early: [] };
  seen.set(file, facts);
  if (!/\.tsx?$/.test(file)) return facts;
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const add = (list, node) => {
    const target = ts.isStringLiteral(node) && locate(file, node.text);
    if (target) list.push(target);
  };
  const visit = (node, inside) => {
    if (ts.isImportDeclaration(node)) {
      if (!onlyTypes(node.importClause)) add(facts.now, node.moduleSpecifier);
      return;
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      if (!node.isTypeOnly) add(facts.now, node.moduleSpecifier);
      return;
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
      add(facts.later, node.arguments[0]);
    if (ts.isCallExpression(node) && node.expression.getText(source) === "t") {
      const [key] = node.arguments;
      if (key && ts.isStringLiteral(key)) {
        facts.asked.add(key.text);
        if (!inside) facts.early.push(key.text);
      }
    }
    if (ts.isStringLiteralLike(node)) facts.literals.add(node.text);
    if (ts.isTemplateExpression(node)) facts.heads.push(node.head.text);
    ts.forEachChild(node, (child) => visit(child, inside || ts.isFunctionLike(node)));
  };
  visit(source, false);
  return facts;
}

/** Every module that arrives with `roots`, but for those already here. */
function reach(roots, stop = new Set()) {
  const found = new Set();
  const queue = [...roots];
  while (queue.length) {
    const file = queue.pop();
    if (found.has(file) || stop.has(file)) continue;
    found.add(file);
    queue.push(...read(file).now);
  }
  return found;
}

const table = path.join(words, "ar.ts");
const owner = new Map(); // word → the file that holds it
for (const file of read(table).now)
  for (const [, key] of readFileSync(file, "utf8").matchAll(/^ {2}"?([\w.-]+)"?:/gm))
    owner.set(key, file);
if (owner.size < 1000) problems.push(`only ${owner.size} words were read from i18n/ar.ts`);

/** The words the screens in `files` can ask for, each with one screen that asks. */
function asked(files) {
  const found = new Map();
  for (const file of files) {
    if (file.startsWith(words)) continue;
    const { literals, heads, asked: named } = read(file);
    for (const key of named) if (owner.has(key)) found.set(key, file);
    // a key kept in a table, `prefix.${code}`, and a "prefix" a helper joins to its code
    const starts = heads.filter((text) => text.includes(".") && !text.includes("/"));
    for (const text of literals) {
      if (!text.includes(".")) continue;
      if (owner.has(text)) found.set(text, file);
      starts.push(`${text}.`);
    }
    for (const start of starts)
      for (const key of owner.keys()) if (key.startsWith(start)) found.set(key, file);
  }
  return found;
}

const wordFiles = (files) => Array.from(files).filter((file) => file.startsWith(`${words}/ar-`));
const shared = new Set(wordFiles(reach([path.join(words, "index.ts")])));
const brings = new Map(); // a word file a page brings → whether a screen that has it uses it
const everAsked = new Set();
const walked = new Set();

/** One page: the words of its own code are there with it, or came with the pages it opened from. */
function walk(page, before, loaded) {
  const have = new Set([...before, ...wordFiles(reach([page]))]);
  const once = `${page} ${Array.from(have).sort().join()}`;
  if (walked.has(once)) return;
  walked.add(once);
  const own = reach([page], loaded);
  for (const [key, file] of asked(own)) {
    const holder = owner.get(key);
    everAsked.add(key);
    brings.set(holder, true);
    if (!have.has(holder))
      problems.push(`${short(page)}: «${key}» (${short(file)}) is in ${short(holder)}`);
  }
  const holders = new Set(owner.values());
  for (const file of have)
    if (holders.has(file) && !shared.has(file) && !brings.has(file)) brings.set(file, false);
  const all = new Set([...loaded, ...own]);
  for (const file of own)
    for (const next of read(file).later) if (!all.has(next)) walk(next, have, all);
}
walk(path.join(client, "main.tsx"), shared, new Set());
for (const [file, used] of brings)
  if (!used) problems.push(`${short(file)} is brought by a page and no screen that has it uses it`);
if (walked.size < 100) problems.push(`only ${walked.size} pages were walked: App.tsx was not read`);

for (const key of owner.keys())
  if (!everAsked.has(key))
    problems.push(`«${key}» (${short(owner.get(key))}) is asked for nowhere`);

for (const [file, { now, early }] of seen) {
  if (file.startsWith(words)) continue;
  if (now.includes(table)) problems.push(`${short(file)} imports the whole table i18n/ar.ts`);
  for (const key of early)
    if (owner.has(key) && !shared.has(owner.get(key)))
      problems.push(`${short(file)} asks for «${key}» while it loads; only a shared word is there`);
}

if (problems.length) {
  console.error(`word surfaces FAILED — ${problems.length}\n${problems.slice(0, 60).join("\n")}`);
  process.exit(1);
}
const report = { words: owner.size, sharedFiles: shared.size, pages: walked.size };
console.log(JSON.stringify({ suite: "word-surfaces", status: "passed", ...report }));
