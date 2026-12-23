/**
 * المرحلة 22, G-16 — dates, numbers and money are written by `num()`, `iqd()`, `day()` and
 * `dayTime()` in client/src/lib/locale.ts (or with its LOCALE), so a second language (P27-9)
 * changes one file. No other file may name the locale. Comments may.
 *
 * Run: pnpm locale:guard
 */
import { clientCodeMatches } from "./helpers/client-source.mjs";

const found = clientCodeMatches(/["'`]ar-IQ["'`]/).filter((hit) => !hit.startsWith("lib/locale.ts:"));
if (found.length) {
  console.error(`a screen names the locale; use @/lib/locale:\n  ${found.join("\n  ")}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "locale-literal", status: "passed" }));
