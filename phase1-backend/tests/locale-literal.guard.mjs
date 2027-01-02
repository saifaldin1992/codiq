/**
 * المرحلة 22, G-16 and ق-567 — dates, numbers and money are written with the one LOCALE of
 * shared/text/locale.ts (on a screen by `num()`, `iqd()`, `day()` and `dayTime()` of
 * client/src/lib/locale.ts), so its digits 123 are the digits everywhere and a second language
 * (P27-9) changes one file. A formatter never names its own locale, nor leaves it to the browser
 * or the machine. `ListFormat("ar")` joins words and writes no number.
 *
 * Run: pnpm locale:guard
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Read by the code, never by a person: the hour in Baghdad, taken apart. */
const MACHINE = /^phase1-backend\/src\/services\/maintenance\.service\.ts$/;
const OWN_LOCALE =
  /(?:NumberFormat|DateTimeFormat|RelativeTimeFormat|toLocale(?:Date|Time)?String)\(\s*(?:["'`)[]|undefined)/;

const files = execFileSync(
  "git",
  ["ls-files", "-co", "--exclude-standard", "client/src", "shared", "phase1-backend/src"],
  { encoding: "utf8" }
)
  .split("\n")
  .filter((file) => /\.tsx?$/.test(file) && !MACHINE.test(file));

const found = files.flatMap((file) =>
  readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line, at) =>
      !/^\s*(\*|\/\*|\/\/)/.test(line) && OWN_LOCALE.test(line)
        ? [`${file}:${at + 1}: ${line.trim().slice(0, 120)}`]
        : []
    )
);
if (found.length) {
  console.error(`a number or a date in its own locale; use LOCALE:\n  ${found.join("\n  ")}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "locale-literal", status: "passed", files: files.length }));
