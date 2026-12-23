/**
 * Every refusal the server writes is read by a person, so it is in Arabic (BE-065): the message of
 * an HttpError, of a `conflict(...)`, and of an object that names a `code` beside its `message`.
 * A literal in either place holds Arabic letters; so does an UPPER_CASE constant used there.
 *
 * Run: pnpm server:words
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const ARABIC = /[\u0600-\u06ff]/;
const files = execFileSync(
  "git",
  ["ls-files", "-co", "--exclude-standard", "phase1-backend/src", "server"],
  {
    encoding: "utf8",
  }
)
  .split("\n")
  .filter((file) => file.endsWith(".ts") && !file.endsWith("openapi.document.ts"));

const parsed = files.map((file) => ({
  file,
  source: ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true),
}));

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}
const isText = (node) =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateExpression(node);

const constants = new Map();
for (const { source } of parsed)
  walk(source, (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      if (/^[A-Z][A-Z0-9_]+$/.test(node.name.text)) constants.set(node.name.text, node.initializer);
  });

/** The texts an expression can become: both sides of a choice, a sum as one, a constant's own. */
function textsOf(node) {
  if (isText(node)) return [node.getText()];
  if (ts.isParenthesizedExpression(node)) return textsOf(node.expression);
  if (ts.isConditionalExpression(node))
    return [...textsOf(node.whenTrue), ...textsOf(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) return [node.getText()];
    return [...textsOf(node.left), ...textsOf(node.right)];
  }
  if (ts.isIdentifier(node) && constants.has(node.text)) {
    const value = constants.get(node.text);
    return isText(value) || ts.isBinaryExpression(value) ? textsOf(value) : [];
  }
  return [];
}

function messageOf(node) {
  if (ts.isNewExpression(node) && /HttpError$/.test(node.expression.getText()))
    return node.arguments?.[2];
  if (ts.isCallExpression(node) && node.expression.getText() === "conflict")
    return node.arguments[1];
  if (!ts.isObjectLiteralExpression(node)) return undefined;
  const named = (name) =>
    node.properties.find(
      (entry) => ts.isPropertyAssignment(entry) && entry.name.getText() === name
    );
  return named("code") ? named("message")?.initializer : undefined;
}

const problems = [];
let messages = 0;
for (const { file, source } of parsed)
  walk(source, (node) => {
    const message = messageOf(node);
    for (const text of message ? textsOf(message) : []) {
      messages += 1;
      // what a template puts between its values; «${message} (${field})» has no words of its own
      const words = text.replace(/\$\{[^}]*\}/g, "");
      if (ARABIC.test(words) || !/[a-z]/i.test(words)) continue;
      const { line } = source.getLineAndCharacterOfPosition(message.getStart());
      problems.push(`  ${file}:${line + 1}: ${text.slice(0, 90).replace(/\s+/g, " ")}`);
    }
  });

if (problems.length) {
  console.error("a person reads this refusal; write it in Arabic:");
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(JSON.stringify({ suite: "server-words", status: "passed", messages }));
