/**
 * ق-385 — the corners of every button are one value, `--codiq-button-radius` in index.css, read by
 * `components/ui/button.tsx` alone: the owner is to choose the shape, and a button with corners of
 * its own would not follow. Finds a `rounded-…` on a button component, or in `buttonLook({…})`,
 * whether written there or kept in a constant.
 */
import { readFileSync } from "node:fs";
import ts from "typescript";
import { lookOf } from "./hand-made-shapes.mjs";

const BUTTONS = /^(?:Button|IconButton|DeleteButton)$/;
/** The first class that sets corners, whatever screen size or state it is for. */
const cornersIn = (look) =>
  look.split(/[\s"'`{}]+/).find((word) => /^rounded(?:-|$)/.test(word.split(":").pop()));

export function ownCorners(file, client) {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    let look = "";
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const named = (each) => each.name?.getText() === "className";
      if (BUTTONS.test(node.tagName.getText()))
        look = lookOf(file, node.attributes.properties.find(named), client);
    } else if (ts.isCallExpression(node) && node.expression.getText() === "buttonLook")
      look = node.getText();
    const corners = cornersIn(look);
    if (corners)
      found.push({ line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, corners });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
