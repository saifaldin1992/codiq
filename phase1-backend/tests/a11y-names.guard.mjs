/**
 * ق-349 — every field and every icon-only button has a name a screen reader can speak. A select
 * under a heading, a number in a table row or a refresh arrow used to be read as «list box» or
 * «button» and nothing more; voice control had nothing to call them by.
 *
 * A field is named by aria-label, aria-labelledby, id (a <label htmlFor>), placeholder or title,
 * by a spread (its caller names it), or by sitting inside a <label> — or inside a component whose
 * body wraps its children in one (Field). A button is icon-only when its children are nothing but
 * self-closing components; it needs aria-label, aria-labelledby or title. components/ui is the
 * primitive kit and is named by its callers.
 *
 * Run: pnpm a11y-names:guard
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { CLIENT_SRC } from "./helpers/client-source.mjs";

const FIELDS = new Set(["input", "textarea", "select"]);
const UNNAMED_INPUT_TYPES = new Set(["hidden", "submit", "file", "checkbox", "radio"]);
const FIELD_NAMES = ["aria-label", "aria-labelledby", "id", "placeholder", "title"];
const BUTTON_NAMES = ["aria-label", "aria-labelledby", "title"];

function tagName(node) {
  return node.tagName.getText();
}

function attrs(opening) {
  const names = new Map();
  let spread = false;
  for (const prop of opening.attributes.properties) {
    if (ts.isJsxSpreadAttribute(prop)) spread = true;
    else names.set(prop.name.getText(), prop.initializer);
  }
  return { names, spread };
}

function openingOf(node) {
  return ts.isJsxElement(node) ? node.openingElement : node;
}

/** Components whose body puts `{children}` inside a <label>: their children are named fields. */
function labelWrappers(source) {
  const wrappers = new Set();
  const holdsChildren = (node) =>
    (ts.isJsxExpression(node) && node.expression?.getText() === "children") ||
    ts.forEachChild(node, holdsChildren) === true;
  const visitBody = (name, body) => {
    const find = (node) => {
      if (ts.isJsxElement(node) && tagName(node.openingElement) === "label" && holdsChildren(node))
        return true;
      return ts.forEachChild(node, find) === true;
    };
    if (find(body)) wrappers.add(name);
  };
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body)
      visitBody(node.name.text, node.body);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      if (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
        visitBody(node.name.text, node.initializer.body);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return wrappers;
}

function literalType(init) {
  if (!init) return undefined;
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression))
    return init.expression.text;
  return undefined;
}

function iconOnly(element) {
  if (!ts.isJsxElement(element)) return false;
  const kids = element.children.filter((kid) => !(ts.isJsxText(kid) && !kid.text.trim()));
  return (
    kids.length > 0 &&
    kids.every((kid) => ts.isJsxSelfClosingElement(kid) && /^[A-Z]/.test(tagName(kid)))
  );
}

/** «line: what» for each unnamed field or icon-only button in one file's text. */
export function unnamed(text, file = "x.tsx", extraWrappers = new Set()) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const wrappers = new Set(["label", ...labelWrappers(source), ...extraWrappers]);
  const found = [];
  const line = (node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node, insideLabel) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = openingOf(node);
      const name = tagName(opening);
      const { names, spread } = attrs(opening);
      if (FIELDS.has(name) && !insideLabel && !spread) {
        const type = literalType(names.get("type"));
        const skip = name === "input" && UNNAMED_INPUT_TYPES.has(type);
        if (!skip && !FIELD_NAMES.some((key) => names.has(key)))
          found.push(`${line(node)}: <${name}> has no accessible name`);
      }
      if ((name === "button" || name === "Button") && !spread && iconOnly(node))
        if (!BUTTON_NAMES.some((key) => names.has(key)))
          found.push(`${line(node)}: icon-only <${name}> has no accessible name`);
      const nowInside = insideLabel || wrappers.has(name);
      ts.forEachChild(node, (kid) => visit(kid, nowInside));
      return;
    }
    ts.forEachChild(node, (kid) => visit(kid, insideLabel));
  };
  visit(source, false);
  return found;
}

function selfTest() {
  const cases = [
    ["<select value={a} onChange={(e) => f(e)}><option /></select>", 1],
    ['<select aria-label={t("x")} onChange={(e) => f(e)} />', 0],
    ["<label>اسم <input value={a} /></label>", 0],
    ['<input type="checkbox" />', 0],
    ['<input id="q" />', 0],
    ["<input {...props} />", 0],
    ['<Button onClick={go}><RefreshCw className="h-4" /></Button>', 1],
    ["<Button onClick={go}><RefreshCw /> تحديث</Button>", 0],
    ['<Button title="x"><X /></Button>', 0],
  ];
  for (const [jsx, count] of cases) {
    const got = unnamed(`const A = () => ${jsx};`).length;
    if (got !== count) throw new Error(`self-test: ${jsx} gave ${got}, expected ${count}`);
  }
  const field = `function Field({ label, children }) { return <label>{label}{children}</label>; }
    const B = () => <Field label="x"><input value={a} /></Field>;`;
  if (unnamed(field).length) throw new Error("self-test: a Field-wrapped input is named");
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (path.relative(CLIENT_SRC, full) !== path.join("components", "ui"))
        out.push(...walk(full));
    } else if (entry.endsWith(".tsx")) out.push(full);
  }
  return out;
}

selfTest();
const files = walk(CLIENT_SRC);
const sharedWrappers = new Set();
for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true
  );
  for (const name of labelWrappers(source)) sharedWrappers.add(name);
}
const found = files.flatMap((file) =>
  unnamed(readFileSync(file, "utf8"), file, sharedWrappers).map(
    (entry) => `${path.relative(CLIENT_SRC, file)}:${entry}`
  )
);
if (found.length) {
  console.error(
    `fields and icon buttons need a name a screen reader can speak:\n${found.join("\n")}`
  );
  process.exit(1);
}
console.log(JSON.stringify({ suite: "a11y-names", status: "passed", files: files.length }));
