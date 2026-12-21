/**
 * ق-283 — the night palette, derived by one rule from the day palette.
 *
 *   1. every day colour token has a night twin, except the brand mark and the scrim;
 *   2. every text/background pair the screens rely on clears its WCAG floor at night;
 *   3. surfaces really are dark and ink really is light (the rule turned them over);
 *   4. client/src/theme-night.css is exactly what the rule gives today;
 *   5. every text/background pair the CODE writes clears its floor by day and at night (ق-370).
 *
 * Run: pnpm night:test
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {
  KEEP,
  PAIRS,
  contrast,
  dayPalette,
  nightCss,
  nightPalette,
  oklchToRgb,
} from "../../tools/night-palette.mjs";

const css = readFileSync("client/src/index.css", "utf8");
const day = dayPalette(css);
const night = nightPalette(day);

const rootNames = [
  ...(/:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "").matchAll(/(--codiq-[a-z-]+):\s*#/g),
].map((match) => match[1]);
const kept = [...KEEP];
for (const name of rootNames) {
  if (kept.includes(name)) assert.ok(!night.has(name), `${name} is never re-coloured at night`);
  else assert.ok(night.has(name), `${name} has a night colour`);
}

const rgb = (name) => oklchToRgb(night.get(name).lch);
for (const [fg, backgrounds, floor] of PAIRS)
  for (const bg of backgrounds) {
    const ratio = contrast(rgb(fg), rgb(bg));
    assert.ok(ratio >= floor, `${fg} on ${bg} at night: ${ratio.toFixed(2)} < ${floor}`);
  }

const L = (name) => night.get(name).lch[0];
assert.ok(L("--codiq-surface") < 0.3 && L("--codiq-canvas") < 0.3, "night surfaces are dark");
assert.ok(L("--codiq-text") > 0.8, "night ink is light");
assert.ok(
  Math.abs(night.get("--codiq-accent").lch[2] - day.get("--codiq-accent").lch[2]) < 1,
  "the hue is kept: the accent is still the brand blue"
);

assert.equal(
  readFileSync("client/src/theme-night.css", "utf8"),
  nightCss(css),
  "theme-night.css is stale — run node tools/night-palette.mjs"
);

// 5. ق-370: what the screens actually pair. A class string that sets both a text colour (a role, or
// plain white) and a role background must clear the floor by day AND at night — the PAIRS above
// only hold the palette to its own promises, this holds the code to them.
const SHAPES = new Set(["rating", "favourite", "negative-icon"]);
const WHITE = [1, 1, 1];
// The storefront speaks the same roles under its own names (`--storefront-accent` is
// `--codiq-accent`): read them through the one alias table, so its buttons are held too.
const aliases = new Map(
  [
    ...readFileSync("client/src/lib/storefront-variables.ts", "utf8").matchAll(
      /"--storefront-([a-z-]+)": "var\(--codiq-([a-z-]+)\)"/g
    ),
  ].map(([, alias, role]) => [alias, role])
);
const asRole = (token) =>
  token.replace(/^(text|bg)-\[var\(--storefront-([a-z-]+)\)\]$/, (whole, kind, alias) =>
    aliases.has(alias) ? `${kind}-codiq-${aliases.get(alias)}` : whole
  );
/**
 * Every string literal in a file, read by the TypeScript parser. A quote-matching regex lost
 * its pairing at the first apostrophe in a comment («the store's») and skipped the rest of the
 * file — ق-370 passed while dozens of white-on-accent buttons went unread (ق-373).
 */
const STRING_KINDS = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
]);
function stringsOf(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  const out = [];
  const visit = (node) => {
    if (STRING_KINDS.has(node.kind)) out.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}
const roleOf = (token) => `--codiq-${token.replace(/^(?:bg|from|via|to)-codiq-/, "")}`;
const screenPairs = new Map();
const tsx = execSync("git ls-files 'client/src/*.tsx' 'client/src/**/*.tsx'")
  .toString()
  .split("\n");
for (const file of tsx.filter(Boolean)) {
  for (const classes of stringsOf(file)) {
    const plain = classes
      .split(/\s+/)
      .filter((token) => !token.includes(":"))
      .map(asRole);
    const fg = plain.find((token) => token === "text-white" || /^text-codiq-[a-z-]+$/.test(token));
    // A gradient is read at both ends (ق-373): white on `from-accent-strong to-accent` is as
    // unreadable at night as white on either alone.
    const backgrounds = plain.filter(
      (token) => /^(?:bg|from|via|to)-codiq-[a-z-]+$/.test(token) && day.has(roleOf(token))
    );
    if (!fg) continue;
    const role = fg === "text-white" ? null : fg.slice(11);
    if (role && !day.has(`--codiq-${role}`)) continue;
    for (const bg of backgrounds) {
      const key = `${fg} on ${bg}`;
      screenPairs.set(key, [...(screenPairs.get(key) ?? []), file]);
    }
  }
}
const colourOf = (palette, name) => oklchToRgb((palette.get(name) ?? day.get(name)).lch);
const weak = [];
for (const [key, where] of screenPairs) {
  const [fg, , bg] = key.split(" ");
  const floor = SHAPES.has(fg.slice(11)) ? 3 : 4.5;
  for (const [when, palette] of [
    ["day", day],
    ["night", night],
  ]) {
    const text = fg === "text-white" ? WHITE : colourOf(palette, `--codiq-${fg.slice(11)}`);
    const ratio = contrast(text, colourOf(palette, roleOf(bg)));
    if (ratio < floor) weak.push(`${when}: ${key} ${ratio.toFixed(2)} < ${floor} (${where[0]})`);
  }
}
assert.deepEqual(weak, [], `text the screens cannot read:\n  ${weak.join("\n  ")}`);

console.log(
  JSON.stringify({
    suite: "night-palette",
    status: "passed",
    colours: night.size,
    pairs: PAIRS.reduce((n, [, bgs]) => n + bgs.length, 0),
    screenPairs: screenPairs.size,
  })
);
