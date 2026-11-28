/**
 * Review batch 7, ت-٦ — no component is defined inside another component's render.
 *
 * ProductCatalogManager wrote `const ProductCard = ({ product }) => (…)` inside its own body and
 * rendered `<ProductCard …/>`. Each render made a NEW component type, so React unmounted and
 * re-mounted every card: the edit form and the variants manager in it lost what the merchant
 * had typed whenever anything else on the page changed. The card lives at module level now
 * (components/catalog/product-card.tsx); this guard keeps the pattern from coming back.
 *
 * The test reads every client file with the TypeScript parser: a capitalised function or arrow
 * declared INSIDE another function, and used as a JSX tag in that file, is refused.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const CLIENT = path.join(ROOT, "client", "src");

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".tsx")) files.push(full);
  }
})(CLIENT);

const isFunction = (node) =>
  ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node);

const problems = [];
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const tags = new Set([...text.matchAll(/<([A-Z]\w*)[\s/>]/g)].map((match) => match[1]));
  const visit = (node, insideFunction) => {
    let name = null;
    if (ts.isFunctionDeclaration(node) && node.name) name = node.name.text;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      if (isFunction(node.initializer)) name = node.name.text;
    if (insideFunction && name && /^[A-Z]/.test(name) && tags.has(name)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      problems.push(
        `${path.relative(ROOT, file)}:${line + 1} — ${name} is defined inside a render`
      );
    }
    ts.forEachChild(node, (child) => visit(child, insideFunction || isFunction(node)));
  };
  visit(source, false);
}
assert.deepEqual(problems, [], `Components at module level:\n  ${problems.join("\n  ")}`);
console.log(JSON.stringify({ suite: "inline-components", status: "passed", files: files.length }));
