/**
 * المرحلة 22، بوابة القبول ١ — the words a screen shows come from the catalog (client/src/i18n),
 * not from Arabic written inside the code, so P27-9 can fill English and Sorani in one table.
 *
 * Today most of the client still writes its Arabic inline: i18n-literal.legacy.json holds each
 * file's count of code lines that contain Arabic letters. A count may fall and may not rise,
 * and a file not in the ledger may hold none. The gate is met when the ledger is empty.
 * Comments may be Arabic; the catalog itself is the one place code may be.
 *
 * Run: pnpm i18n:guard            (check)
 *      pnpm i18n:guard --write    (after moving text out: lower the ledger to today's counts)
 *      pnpm i18n:guard --write --split <file>    (after a verbatim split of <file>: its lines
 *                                  move to the new files; together they may not outnumber it)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { clientCodeMatches } from "./helpers/client-source.mjs";

const LEDGER = new URL("./i18n-literal.legacy.json", import.meta.url);
const ledger = JSON.parse(readFileSync(LEDGER, "utf8"));

const counts = {};
for (const hit of clientCodeMatches(/[؀-ۿ]/)) {
  const file = `client/src/${hit.slice(0, hit.indexOf(":"))}`;
  if (file.startsWith("client/src/i18n/")) continue;
  counts[file] = (counts[file] ?? 0) + 1;
}

const splitAt = process.argv.indexOf("--split");
const split = splitAt > 0 ? process.argv[splitAt + 1] : null;
const fresh = Object.keys(counts).filter((file) => !(file in ledger));
const moved = [split, ...fresh].reduce((sum, file) => sum + (counts[file] ?? 0), 0);
if (split && moved <= (ledger[split] ?? 0)) for (const file of fresh) ledger[file] = counts[file];

const worse = Object.entries(counts)
  .filter(([file, count]) => count > (ledger[file] ?? 0))
  .map(([file, count]) => `  ${file}: ${count} lines with Arabic (allowed ${ledger[file] ?? 0})`);
if (worse.length) {
  console.error(
    `text written in the code; put it in client/src/i18n and use t():\n${worse.join("\n")}`
  );
  process.exit(1);
}
if (process.argv.includes("--write")) {
  const lowered = Object.fromEntries(
    Object.keys(counts)
      .sort()
      .map((file) => [file, counts[file]])
  );
  writeFileSync(LEDGER, `${JSON.stringify(lowered, null, 1)}\n`);
}
const left = Object.values(counts).reduce((sum, count) => sum + count, 0);
const files = Object.keys(counts).length;
console.log(JSON.stringify({ suite: "i18n-literal", status: "passed", linesLeft: left, files }));
