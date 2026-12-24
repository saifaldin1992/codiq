/**
 * ق-491 — an act that cannot be taken back asks first, and it asks one way: the platform's own
 * question (`askFirst`, `askDelete`, `askConfirm`, `askText`) or `DeleteConfirmSheet`.
 *
 * `unasked()` counts, in each screen, the places that delete (a "DELETE" request, or a call of a
 * function in lib/ that sends one) and the questions; a screen with fewer questions than deletions
 * must be in `UNDONE_BY_A_PRESS`, which says how the act is taken back. `pressAgain()` finds a
 * button that turns itself into the question.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { CLIENT_SRC, clientCodeMatches } from "./client-source.mjs";

/** file → how many of its deletions need no question, and how each is taken back. */
const UNDONE_BY_A_PRESS = {
  "components/PendingEmailChange.tsx": [1, "the change is asked for again"],
  "components/AccountSecurityPanel.tsx": [1, "the device signs in again"],
  "market/market-favourites.ts": [2, "the same heart puts it back"],
  "market/pages/MarketCartPage.tsx": [1, "the product goes back into the cart"],
  "components/ProductReviews.tsx": [1, "the question is in reviews/review-row.tsx"],
  "components/push/PushCard.tsx": [1, "the same switch turns it on"],
  "components/WishlistButton.tsx": [1, "the same heart puts it back"],
  "pages/CustomerWishlistPage.tsx": [1, "the product's heart puts it back"],
  "pages/StorefrontCartPage.tsx": [1, "the product goes back into the cart"],
  "messaging/http.ts": [2, "blocking is a switch; deleting a message asks in useThreadActions.ts"],
};
const ASKS = new Set(["askFirst", "askDelete", "askConfirm", "askText", "DeleteConfirmSheet"]);

const files = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory() ? files(full) : /\.tsx?$/.test(entry) ? [full] : [];
  });
const walk = (node, visit) => {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
};
/** A "DELETE" written as a value, not as a type. */
const isDelete = (node) =>
  ts.isStringLiteral(node) && node.text === "DELETE" && !ts.isLiteralTypeNode(node.parent);

/** The names a file of functions gives to its deletions: `removeBrand`, `storefrontApi.x`. */
function senders(source) {
  const names = [];
  walk(source, (node) => {
    if (!isDelete(node)) return;
    for (let up = node.parent; up; up = up.parent) {
      if (ts.isPropertyAssignment(up) && up.name.getText() !== "method") {
        const owner = up.parent.parent;
        if (ts.isVariableDeclaration(owner))
          names.push(`${owner.name.getText()}.${up.name.getText()}`);
        return;
      }
      if (ts.isFunctionDeclaration(up)) return void names.push(up.name.text);
      if (ts.isVariableStatement(up) && ts.isSourceFile(up.parent))
        return void names.push(up.declarationList.declarations[0].name.getText());
    }
  });
  return names;
}

export function unasked() {
  const parsed = files(CLIENT_SRC)
    .filter((file) => !file.includes(`${path.sep}i18n${path.sep}`))
    .map((file) => ({
      name: path.relative(CLIENT_SRC, file).replaceAll(path.sep, "/"),
      source: ts.createSourceFile(
        file,
        readFileSync(file, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      ),
    }));
  // The functions in lib/ (and a folder's own kit) that send a deletion for a screen.
  const kits = parsed.filter((one) => one.name.endsWith(".ts") && !UNDONE_BY_A_PRESS[one.name]);
  const known = new Set(kits.flatMap((one) => senders(one.source)));
  const found = [];
  for (const { name, source } of parsed) {
    if (kits.some((one) => one.name === name)) continue;
    let deletions = 0;
    let questions = 0;
    const brought = new Set();
    walk(source, (node) => {
      if (ts.isImportSpecifier(node)) brought.add(node.name.text);
      if (isDelete(node)) deletions += 1;
      if (ts.isCallExpression(node)) {
        const called = node.expression.getText();
        if (known.has(called) && brought.has(called.split(".")[0])) deletions += 1;
        if (ASKS.has(called)) questions += 1;
      }
      if (ts.isJsxOpeningLikeElement(node) && ASKS.has(node.tagName.getText())) questions += 1;
      // The sheet is itself the question.
      if (ts.isFunctionDeclaration(node) && ASKS.has(node.name?.text)) questions += 1;
    });
    const allowed = UNDONE_BY_A_PRESS[name]?.[0] ?? 0;
    if (deletions - questions > allowed)
      found.push(`${name}: ${deletions} deletions, ${questions} questions`);
  }
  return found;
}

/** A state that means «press me again», or its words. */
export const pressAgain = () =>
  clientCodeMatches(/\bset(?:Armed|Confirming|ConfirmDelete|ConfirmingId)\(|متأكد؟ اضغط/);
