/**
 * ق-487 — one name for one thing, and plain words on every screen.
 *
 * Every text in `client/src`, `shared` and `phase1-backend/src` is read out of the source (a
 * string, a template, the words between two tags) and held to `helpers/plain-words.mjs`: no old
 * name, no programmer's word. A text of a screen also has no Latin word beyond a company's name,
 * and one of the market no dialect. No text writes a number in other digits than 123 (ق-567).
 *
 * What is not read, and why:
 *   - a word whose key ends in `.forDeveloper`: a line for the merchant's own programmer
 *   - `placeholder`: an example of what to type (the old names are refused there too)
 *   - NOT_A_SCREEN, each with its reason
 *
 * Run: pnpm plain-words:guard
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { oldDigits, oldNames, plainWordProblems } from "./helpers/plain-words.mjs";

const NOT_A_SCREEN = [
  [/http\/openapi\.document\.ts$/, "generated from the texts read here"],
  [/modules\/messaging\/assistant\.ts$/, "words a customer may type to the assistant"],
  [/src\/config\/(environment|session|database)-/, "the server's own log at start"],
  [
    /notifications\/mail-headers\.ts$/,
    "the sender's name beside his address: Latin on both copies",
  ],
];
/** The front page has its own words, for its own reader; the names are the same (ق-487). */
const FRONT_PAGE = /pages\/home\/|components\/landing\/|i18n\/ar-(home-(numbers|story)|landing)\./;
const SHOWN = new Set(["title", "label", "alt", "aria-label", "hint", "description", "heading"]);
const ARABIC = /[\u0621-\u064a]/;

const files = execFileSync(
  "git",
  ["ls-files", "-co", "--exclude-standard", "client/src", "shared", "phase1-backend/src"],
  { encoding: "utf8" }
)
  .split("\n")
  .filter((file) => /\.tsx?$/.test(file) && !NOT_A_SCREEN.some(([path]) => path.test(file)));

/** The words of a node, with its `${…}` left out; undefined when it holds none. */
function textOf(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isJsxText(node)) return node.text;
  if (ts.isTemplateExpression(node))
    return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" 0 ");
  return undefined;
}

const attributeOf = (node) =>
  ts.isJsxAttribute(node.parent) ? node.parent.name.getText() : undefined;
const forDeveloper = (node) =>
  ts.isPropertyAssignment(node.parent) &&
  /\.forDeveloper$/.test(node.parent.name.getText().replaceAll('"', ""));
/** Latin letters alone are words between two tags, in what a reader is told, and in `i18n/ar-*`. */
const inTable = (node) =>
  ts.isPropertyAssignment(node.parent) &&
  node.parent.initializer === node &&
  /\/i18n\/ar-/.test(node.getSourceFile().fileName);
const seen = (node) => ts.isJsxText(node) || SHOWN.has(attributeOf(node)) || inTable(node);
const isSql = (text) => /\b(SELECT|UPDATE|INSERT|DELETE|FROM)\b/.test(text);

const problems = [];
let texts = 0;
for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const place = {
    screen: file.startsWith("client/"),
    market: /client\/src\/market\/|ar-market|src\/modules\/market-/.test(file),
  };
  const read = (node) => {
    const text = textOf(node);
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    const refuse = (found, said) => {
      for (const problem of found)
        problems.push(
          `  ${file}:${line + 1}: ${problem} — ${said.replace(/\s+/g, " ").trim().slice(0, 90)}`
        );
    };
    if (text !== undefined) refuse(oldDigits(text), text);
    if (text !== undefined && (ARABIC.test(text) || seen(node)) && !isSql(text)) {
      texts += 1;
      const example = attributeOf(node) === "placeholder" || FRONT_PAGE.test(file);
      const said = text.replace(/\{\w+\}/g, " 0 ").replace(/&\w+;/g, " ");
      const found = forDeveloper(node)
        ? []
        : example
          ? oldNames(said)
          : plainWordProblems(said, place);
      refuse(found, said);
    }
    ts.forEachChild(node, read);
  };
  read(source);
}

if (problems.length) {
  console.error(`✗ ${problems.length} text(s) in words this platform does not use (ق-487):`);
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(JSON.stringify({ suite: "plain-words", status: "passed", files: files.length, texts }));
