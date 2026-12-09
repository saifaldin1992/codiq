/**
 * المرحلة 22 (D-22) — the page's direction is set once, on <html> (client/index.html), and the
 * components do not repeat it. 90 `dir="rtl"` copies sat in 52 components; with i18n a second
 * language changes one attribute, not ninety. A box that must follow its own text inside a
 * left-to-right row (the logo lockup) uses `dir="auto"`; a number or a code that must read left
 * to right still says `dir="ltr"`. Comments may name the old attribute; code may not.
 *
 * Run: pnpm direction:guard
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { clientCodeMatches } from "./helpers/client-source.mjs";

const FIXED_RTL = /\bdir=["{]+rtl/;

const found = clientCodeMatches(FIXED_RTL);

const html = readFileSync(fileURLToPath(new URL("../../client/index.html", import.meta.url)), "utf8");
if (!/<html lang="ar" dir="rtl">/.test(html)) found.push("client/index.html: <html> lost its dir");

if (found.length) {
  console.error(`page direction is set on <html> only; remove these:\n${found.join("\n")}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "page-direction", status: "passed" }));
