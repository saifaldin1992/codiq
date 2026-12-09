/**
 * المرحلة 22 — dates, numbers and money are formatted with LOCALE (client/src/lib/locale.ts),
 * not a literal "ar-IQ" in each screen, so a second language (P27-9) changes one file.
 *
 * 116 screens named the locale themselves. 92 now read it from lib/locale. The other 24 are
 * over their size limit, and the import would have grown them; they are listed in
 * locale-literal.legacy.json with their count, which may fall and may not rise. A screen
 * not in the ledger may not name the locale at all. Comments may.
 *
 * Run: pnpm locale:guard
 */
import { readFileSync } from "node:fs";
import { clientCodeMatches } from "./helpers/client-source.mjs";

const ledger = JSON.parse(
  readFileSync(new URL("./locale-literal.legacy.json", import.meta.url), "utf8")
);
const counts = {};
for (const hit of clientCodeMatches(/"ar-IQ"/)) {
  const file = `client/src/${hit.slice(0, hit.indexOf(":"))}`;
  if (file === "client/src/lib/locale.ts") continue;
  counts[file] = (counts[file] ?? 0) + 1;
}
const worse = Object.entries(counts)
  .filter(([file, count]) => count > (ledger[file] ?? 0))
  .map(([file, count]) => `  ${file}: ${count} (allowed ${ledger[file] ?? 0})`);
if (worse.length) {
  console.error(`a screen names the locale; import LOCALE from "@/lib/locale":\n${worse.join("\n")}`);
  process.exit(1);
}
const left = Object.values(counts).reduce((sum, count) => sum + count, 0);
console.log(JSON.stringify({ suite: "locale-literal", status: "passed", legacyLeft: left }));
