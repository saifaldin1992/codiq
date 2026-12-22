/**
 * Review batch 7, ت-١ — every day and hour a person types or reads in the client is Baghdad's.
 *
 * Found in batch 7: «the day» was UTC midnight on the orders list, the order export, the finance
 * reports, the settlement period and the dashboard's «today» (an order at 01:00 in Baghdad fell
 * on yesterday); a coupon chosen to «end on the 30th» ended at 03:00 on the 30th; the store's
 * maintenance return time, read back as UTC into a `datetime-local` and saved as local time,
 * moved three hours earlier on every save; schedules typed by the owner were read in whatever
 * zone the browser was in.
 *
 * One module does the arithmetic (`client/src/lib/baghdad-time.ts`). This guard holds it there:
 *   1. the helpers answer for Baghdad, whatever the zone of the machine running them;
 *   2. no other client file writes a day bound, a zone offset sum or a `datetime-local` slice;
 *   4. every date SHOWN is Baghdad's: main.tsx installs the zone before the first render
 *      (owner's decision, 2026-11-28);
 *   3. a file with a `type="datetime-local"` input imports the module (a plain `type="date"`
 *      may hold a date-only value, like a pre-order day, that is never an instant).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.TZ = "America/New_York"; // a browser far from Baghdad: the answers must not move
const time = await import("../../client/src/lib/baghdad-time.ts");

// 1. the helpers
assert.equal(time.baghdadDayOf("2026-11-27T22:30:00.000Z"), "2026-11-28", "01:30 in Baghdad");
assert.equal(time.baghdadDayOf("2026-11-27T20:59:59.000Z"), "2026-11-27", "23:59 in Baghdad");
assert.equal(time.dayStartIso("2026-11-28"), "2026-11-27T21:00:00.000Z");
assert.equal(time.dayEndIso("2026-11-30"), "2026-11-30T20:59:59.999Z", "the whole 30th");
assert.equal(time.fromBaghdadInput("2026-11-28T15:00"), "2026-11-28T12:00:00.000Z");
assert.equal(time.toBaghdadInput("2026-11-28T12:00:00.000Z"), "2026-11-28T15:00");
for (const typed of ["2026-11-28T15:00", "2026-12-31T23:30", "2027-01-01T00:00"])
  assert.equal(time.toBaghdadInput(time.fromBaghdadInput(typed)), typed, "a save is a no-op");
assert.equal(time.toBaghdadInput(null), "");
assert.equal(time.baghdadDayOf(time.dayForDisplay("2026-11-01")), "2026-11-01");
assert.match(time.baghdadToday(), /^\d{4}-\d{2}-\d{2}$/);
assert.equal(time.baghdadMonthKey(), time.baghdadToday().slice(0, 7));

// The shared formatters are built before main.tsx runs: they name the zone themselves.
const locale = await import("../../client/src/lib/locale.ts");
const late = new Date(time.fromBaghdadInput("2026-11-28T01:30")); // 22:30 UTC on the 27th
const inBaghdad = { dateStyle: "medium", timeZone: "Asia/Baghdad" };
assert.equal(
  locale.dayFormat.format(late),
  new Intl.DateTimeFormat(locale.LOCALE, inBaghdad).format(late)
);
assert.equal(
  locale.dateTimeFormat.format(late),
  new Intl.DateTimeFormat(locale.LOCALE, { ...inBaghdad, timeStyle: "short" }).format(late)
);

// 2 and 3. the rest of the client
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(HERE, "..", "..", "client", "src");
const MODULE = path.join(CLIENT, "lib", "baghdad-time.ts");
const FORBIDDEN = [
  { pattern: /T00:00:00|T23:59:59|T12:00:00/, why: "a day bound written by hand" },
  { pattern: /getTimezoneOffset/, why: "the browser's zone" },
  // A calendar read off the device: its day, month, year or hour is the browser's, not Baghdad's.
  { pattern: /\.get(FullYear|Month|Date|Hours|Minutes)\(\)/, why: "the browser's calendar" },
  { pattern: /\.slice\(0, 16\)/, why: "a datetime-local value cut from an ISO string" },
  {
    pattern: /toISOString\(\)\.slice\(0, 10\)|[a-z]At\.slice\(0, 10\)/,
    why: "a UTC day cut from an instant",
  },
];
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full !== path.join(CLIENT, "components", "ui")) walk(full);
    } else if (/\.(ts|tsx)$/.test(entry.name) && full !== MODULE) files.push(full);
  }
})(CLIENT);

const problems = [];
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const relative = path.relative(path.resolve(CLIENT, "..", ".."), file);
  const lines = source.split("\n");
  lines.forEach((line, index) => {
    // A date FORMATTED with an explicit `timeZone:` (a few lines on) reads the same anywhere.
    if (/timeZone:/.test(lines.slice(index, index + 6).join("\n"))) return;
    for (const rule of FORBIDDEN)
      if (rule.pattern.test(line)) problems.push(`${relative}:${index + 1} — ${rule.why}`);
  });
  // The module itself, or a sibling it imports that uses it (a split file's `shared`).
  const siblings = [...source.matchAll(/from "(\.\.?\/[^"]+)"/g)].map((m) =>
    path.resolve(path.dirname(file), m[1])
  );
  const reaches = (text) => text.includes("@/lib/baghdad-time");
  const viaSibling = siblings.some((base) =>
    [`${base}.tsx`, `${base}.ts`].some(
      (f) => fs.existsSync(f) && reaches(fs.readFileSync(f, "utf8"))
    )
  );
  if (source.includes('type="datetime-local"') && !reaches(source) && !viaSibling)
    problems.push(`${relative} — a datetime-local input without @/lib/baghdad-time`);
}
// 4. Every date SHOWN is shown in Baghdad (owner, 2026-11-28): main.tsx installs the default
//    zone before the first render, and it does what it says — here, on New York's clock.
time.showDatesInBaghdad();
const lateNight = new Date(time.fromBaghdadInput("2026-11-28T01:30")); // 22:30 UTC on the 27th
assert.equal(lateNight.toLocaleDateString("en-GB"), "28/11/2026", "a Date shows Baghdad's day");
assert.equal(new Intl.DateTimeFormat("en-GB").format(lateNight), "28/11/2026", "so does Intl");
assert.match(lateNight.toLocaleTimeString("en-GB"), /^01:30/, "and Baghdad's hour");
assert.match(lateNight.toLocaleString("en-GB", { timeZone: "UTC" }), /22:30/, "a named zone stays");
assert.equal((1234567).toLocaleString("en-US"), "1,234,567", "numbers are untouched");
const main = fs.readFileSync(path.join(CLIENT, "main.tsx"), "utf8");
if (
  !/showDatesInBaghdad\(\);/.test(main) ||
  main.indexOf("showDatesInBaghdad();") > main.indexOf("createRoot(")
)
  problems.push("client/src/main.tsx — showDatesInBaghdad() must run before the first render");
assert.deepEqual(problems, [], `Baghdad time, in one place:\n  ${problems.join("\n  ")}`);

console.log(JSON.stringify({ suite: "baghdad-time", status: "passed", files: files.length }));
