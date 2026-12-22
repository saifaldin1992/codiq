/**
 * ق-381, ق-382 — shapes that were written by hand all over the client and are components now:
 *   <Badge>      a rounded-full label on a soft colour
 *   <IconTile>   a soft square (or circle) holding one icon
 *   <TextField>, <SelectField>, <TextAreaField>   an outlined field
 *   <Card>       a white box with large corners
 *   <Button>, and <Chip> for one choice among a few; `buttonLook()` on a link that looks like one
 * A row of a list and a picture one can press are buttons too, and keep their own look. What
 * floats over the page (a menu, a sheet, a dialog: `shadow-lg` and up, or corners on one side) is
 * not a card.
 * A look kept in a constant (`const input = "w-full rounded-xl border …"`), here or in the file it
 * is imported from, is read as if it were written on the tag: that is how most fields were copied.
 * A shape in the store's own colours (`--storefront-…`), one laid over a picture (`absolute`) and
 * a colour picker are not these, and stay where they are.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

const SOFT = /\bbg-codiq-(?:accent|neutral|success|warning|danger)-soft\b/;
const FIELDS = { input: "<TextField>", select: "<SelectField>", textarea: "<TextAreaField>" };
const parsed = new Map();

function sourceOf(file) {
  if (!parsed.has(file)) {
    const text = readFileSync(file, "utf8");
    parsed.set(file, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  }
  return parsed.get(file);
}

function importedFile(from, spec, client) {
  if (!/^(?:@\/|\.)/.test(spec)) return null;
  const base = spec.startsWith("@/") ? join(client, spec.slice(2)) : join(dirname(from), spec);
  return [`${base}.tsx`, `${base}.ts`].find((path) => existsSync(path)) ?? null;
}

const imports = (node, name) =>
  node.importClause?.namedBindings?.elements?.some((each) => each.name.text === name) ?? false;

/** A constant's look: one string, some added together, a joined list, or `(on) => …`. */
const written = (code) =>
  /^\[[^]*\]\.join\(" "\)$/.test(code)
    ? code.slice(1, code.lastIndexOf("]")).replace(/"\s*,\s*"?/g, " ")
    : /^(?:["'`]|\([^)]*\)(?:: string)? =>)/.test(code)
      ? code
      : "";

/** The text of the constant `name` as `file` sees it, following one import; "" when unknown. */
function constant(file, name, client, hop = true) {
  let text = "";
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText() === name && node.initializer)
      text ||= written(node.initializer.getText());
    if (hop && ts.isImportDeclaration(node) && imports(node, name)) {
      const from = importedFile(file, node.moduleSpecifier.text, client);
      if (from) text ||= constant(from, name, client, false);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceOf(file));
  return text;
}

/** What `className` says, with its constants written out. */
export function lookOf(file, attribute, client) {
  const said = attribute?.initializer?.getText() ?? "";
  if (said.startsWith('"')) return said;
  const names = said.replace(/"[^"]*"/g, "").match(/\b[A-Za-z_]\w*\b(?!-)/g) ?? [];
  return [said, ...new Set(names.map((name) => constant(file, name, client)))].join(" ");
}

const CARD_TAG = /^(?:div|section|article|aside|form|li|ul|ol|details|fieldset|label|a|Link)$/;
function isCard(tag, look) {
  if (!CARD_TAG.test(tag) || !/(?<![:\w-])bg-codiq-surface(?![\w/-])/.test(look)) return false;
  if (
    /\bshadow-(?:lg|xl|2xl)\b|\bfixed\b|\bbg-codiq-accent(?!-)/.test(look) ||
    !/(?<![:\w-])p[xy]?-/.test(look)
  )
    return false;
  return /(?<![:\w-])rounded-(?:2xl|3xl|\[[23]\dpx\])/.test(look);
}

const PRESSED = /\?\s*["'`][^"'`]*\bbg-codiq-accent(?:-soft|-strong)?\b/;
/** What a button may be besides a button: a row of a list, a picture, a card one can press. */
const NOT_A_BUTTON = [
  /\bsr-only\b|\bfixed\b|\bh-full\b|\baspect-|\boverflow-hidden\b|\bflex-col\b|\bitems-start\b/,
  /\btext-(?:right|start|left)\b|\bjustify-between\b|\bhover:opacity-/,
  /\bw-full items-center (?!justify-center)/,
];
const barePicture = (inside) =>
  inside.length === 1 && /^<[A-Z]\w* className="h-/.test(inside[0].getText());
function buttonOf(tag, look, inside) {
  if (tag === "button" && !look && barePicture(inside)) return "<Button>"; // an icon with no look
  if (!/^(?:button|a|Link)$/.test(tag) || !/[a-z]-/.test(look)) return null;
  if (NOT_A_BUTTON.some((each) => each.test(look))) return null;
  if (PRESSED.test(look) || /\baria-(?:pressed|checked):/.test(look))
    return tag === "button" ? "<Chip>" : null;
  if (tag === "button") return "<Button>";
  const drawn = /\bbg-codiq-accent(?![\w-])/.test(look) || /(?<![:\w-])border(?![\w-])/.test(look);
  return drawn && /\brounded-/.test(look) && /\b(?:py|h)-\d/.test(look) ? "buttonLook()" : null;
}

/** The component this tag is a hand-made copy of, or null. */
function shapeOf(tag, look, element) {
  const inside = ts.isJsxElement(element)
    ? element.children.filter((child) => child.getText().trim())
    : [];
  if (/--storefront-|\babsolute\b/.test(look)) return null;
  if (isCard(tag, look)) return "<Card>";
  if (/^(?:button|a|Link)$/.test(tag)) return buttonOf(tag, look, inside);
  if (FIELDS[tag]) {
    const outlined = /\bborder-codiq-/.test(look) && /\brounded-/.test(look);
    return outlined && !/cursor-pointer/.test(look) ? FIELDS[tag] : null;
  }
  if (!/^(?:span|p|div|b|strong)$/.test(tag)) return null;
  // A colour picked from a table (`${STATUS[x].className}`) makes a badge as much as a named one.
  const picked = /\$\{/.test(look) && /\bfont-(?:semi)?bold\b/.test(look) && !/\bbg-/.test(look);
  if (/\brounded-full\b/.test(look) && /\bpx-/.test(look) && (picked || SOFT.test(look)))
    return "<Badge>";
  if (!SOFT.test(look)) return null;
  const square = /\bh-(8|9|1\d) w-\1\b/.test(look) && /place-items-|justify-center/.test(look);
  const icon = inside.length === 1 && ts.isJsxSelfClosingElement(inside[0]);
  return square && icon && /^<[A-Z][^>]* className="h-/.test(inside[0].getText())
    ? "<IconTile>"
    : null;
}

/** Every hand-made copy in one .tsx file: { line, use, node }. `client` is client/src. */
export function handMadeShapes(file, client) {
  const source = sourceOf(file);
  const found = [];
  const visit = (node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const className = opening.attributes.properties.find(
        (each) => each.name?.getText() === "className"
      );
      const look = lookOf(file, className, client);
      const use = shapeOf(opening.tagName.getText(), look, node);
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      if (use) found.push({ line: line + 1, use, node });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
