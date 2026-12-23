/**
 * Every field of a request's shape that holds a text or a number — what a person could write in a
 * box — with the file it is in. An id, a switch and a choice from a list are not written, so they
 * are left out; a shape inside a shape is read for its own fields.
 */
import ts from "typescript";

const SHAPE = /^z\s*\.\s*(object|strictObject|looseObject)$|\.(extend|safeExtend)$/;
const WRITTEN = new Set(["string", "number", "int", "coerce", "email", "url", "iso"]);

const isShape = (node) =>
  ts.isCallExpression(node) &&
  SHAPE.test(node.expression.getText()) &&
  node.arguments[0] !== undefined &&
  ts.isObjectLiteralExpression(node.arguments[0]);

function walk(node, visit) {
  if (visit(node) !== false) ts.forEachChild(node, (child) => walk(child, visit));
}

/** The rules and rule makers that have a name: `const text = (max) => z.string().max(max)`. */
function namedRules(parsed) {
  const rules = new Map();
  for (const { file, source } of parsed)
    walk(source, (node) => {
      const body =
        (ts.isVariableDeclaration(node) && node.initializer) ||
        (ts.isFunctionDeclaration(node) && node.body);
      if (!body || !node.name || !ts.isIdentifier(node.name)) return;
      const same = rules.get(node.name.text) ?? [];
      rules.set(node.name.text, [...same, { file, body }]);
    });
  return rules;
}

/** What a field is made of: the words after `z.`, through every named rule it uses. */
function kindsOf(value, file, rules, seen = new Set()) {
  const kinds = new Set();
  walk(value, (node) => {
    if (isShape(node)) return false;
    if (ts.isPropertyAccessExpression(node)) {
      if (node.expression.getText() === "z") kinds.add(node.name.text);
      if (node.name.text === "uuid") kinds.add("uuid");
    }
    const isName =
      ts.isIdentifier(node) &&
      !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node);
    if (!isName || seen.has(node.text) || !rules.has(node.text)) return true;
    seen.add(node.text);
    const same = rules.get(node.text);
    const rule = same.find((one) => one.file === file) ?? same[0];
    for (const kind of kindsOf(rule.body, rule.file, rules, seen)) kinds.add(kind);
    return true;
  });
  return kinds;
}

/** @param parsed `[{ file, source }]` of the files that read shapes. Returns field → file. */
export function typedFields(parsed) {
  const rules = namedRules(parsed);
  const fields = new Map();
  for (const { file, source } of parsed)
    walk(source, (node) => {
      if (!isShape(node)) return;
      for (const entry of node.arguments[0].properties) {
        if (!entry.name) continue;
        const kinds = kindsOf(entry.initializer ?? entry.name, file, rules);
        if (kinds.has("uuid") || ![...kinds].some((kind) => WRITTEN.has(kind))) continue;
        const field = entry.name.getText().replace(/"/g, "");
        if (!fields.has(field)) fields.set(field, file);
      }
    });
  return fields;
}
