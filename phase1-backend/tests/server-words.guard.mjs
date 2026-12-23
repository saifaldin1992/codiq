/**
 * Every refusal the server writes is read by a person, so it is in Arabic (BE-065): the message of
 * an HttpError, of a `conflict(...)`, and of an object that names a `code` beside its `message`.
 * A literal in either place holds Arabic letters; so does an UPPER_CASE constant used there.
 *
 * The same holds for a rule of a request's shape (ق-458): the sentence written beside the rule, and
 * the one the platform says for a rule that has none — for every way zod can refuse a value.
 *
 * Run: pnpm server:words
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import { z } from "zod";
import { parseOrThrow } from "../src/http/validate.ts";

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

/** The rules of zod whose second argument is the sentence of a refusal. */
const RULES =
  /\.(min|max|length|regex|refine|gt|gte|lt|lte|multipleOf|startsWith|endsWith|includes)$/;
const WORDS_OF_A_RULE = new Set(["message", "error", "required_error", "invalid_type_error"]);
const readsShapes = (source) => /from "zod"/.test(source.text);

/** What a rule of a shape says: `.min(2, "…")`, or `{ message: "…" }` among a call's arguments. */
function ruleWords(node, source) {
  if (!ts.isCallExpression(node) || !readsShapes(source)) return [];
  const words = [];
  if (RULES.test(node.expression.getText()) && node.arguments[1]) words.push(node.arguments[1]);
  for (const argument of node.arguments)
    if (ts.isObjectLiteralExpression(argument))
      for (const entry of argument.properties)
        if (ts.isPropertyAssignment(entry) && WORDS_OF_A_RULE.has(entry.name.getText()))
          words.push(entry.initializer);
  return words;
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
    for (const message of [messageOf(node), ...ruleWords(node, source)].filter(Boolean)) {
      for (const text of textsOf(message)) {
        messages += 1;
        // what a template puts between its values; «${message} (${field})» has no words of its own
        const words = text.replace(/\$\{[^}]*\}/g, "");
        if (ARABIC.test(words) || !/[a-z]/i.test(words)) continue;
        const { line } = source.getLineAndCharacterOfPosition(message.getStart());
        problems.push(`  ${file}:${line + 1}: ${text.slice(0, 90).replace(/\s+/g, " ")}`);
      }
    }
  });

/** One value refused for every reason zod has, by a rule that says nothing itself. */
const REFUSED = {
  invalid_type: [z.string(), z.number(), z.int(), z.boolean(), z.date(), z.array(z.string())].map(
    (schema) => [schema, null]
  ),
  too_small: [
    [z.string().min(1), ""],
    [z.string().min(2), "ا"],
    [z.number().min(5), 1],
    [z.array(z.string()).min(3), []],
  ],
  too_big: [
    [z.string().max(2), "ثلاثة"],
    [z.number().max(5), 9],
    [z.array(z.string()).max(1), ["١", "٢"]],
  ],
  invalid_format: [
    z.email(),
    z.url(),
    z.uuid(),
    z.iso.datetime(),
    z.iso.date(),
    z.string().regex(/^a$/),
  ].map((schema) => [schema, "؟"]),
  not_multiple_of: [[z.number().multipleOf(250), 100]],
  unrecognized_keys: [[z.object({}).strict(), { surprise: 1 }]],
  invalid_union: [
    [z.union([z.string(), z.number()]), null],
    [z.discriminatedUnion("kind", [z.object({ kind: z.literal("a") })]), { kind: "b" }],
  ],
  invalid_key: [[z.record(z.string().max(1), z.string()), { long: "x" }]],
  invalid_element: [[z.map(z.any(), z.string()), new Map([[{}, 1]])]],
  invalid_value: [[z.enum(["a", "b"]), "c"]],
  custom: [[z.string().refine(() => false), "x"]],
};
const ENGLISH = /[a-z]{2,}/i;
for (const [code, cases] of Object.entries(REFUSED))
  for (const [schema, value] of cases) {
    messages += 1;
    let refusal = null;
    try {
      parseOrThrow(z.object({ fullName: schema }), { fullName: value });
    } catch (error) {
      refusal = error;
    }
    const said = [refusal?.message, ...(refusal?.details.fields ?? []).map((one) => one.message)];
    if (refusal?.details.fields[0].code !== code)
      problems.push(`  a value refused for «${code}» was refused for something else`);
    for (const sentence of said)
      if (!ARABIC.test(sentence) || ENGLISH.test(sentence.replace(/«[^»]*»/g, "")))
        problems.push(`  «${code}» without a sentence of its own: ${sentence}`);
  }

const boxed = (() => {
  try {
    parseOrThrow(z.object({ customer: z.object({ phone: z.string().min(4) }) }), { customer: {} });
  } catch (error) {
    return error.message;
  }
})();
if (boxed !== "رقم الهاتف: هذه الخانة مطلوبة.") problems.push(`  the box is not named: ${boxed}`);

if (problems.length) {
  console.error("a person reads this refusal; write it in Arabic:");
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(JSON.stringify({ suite: "server-words", status: "passed", messages }));
