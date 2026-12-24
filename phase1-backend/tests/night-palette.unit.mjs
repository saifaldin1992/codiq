/**
 * ق-283 — the night palette, derived by one rule from the day palette.
 *
 *   1. every day colour token has a night twin, except the brand mark and the scrim;
 *   2. every text/background pair the screens rely on clears its WCAG floor at night;
 *   3. surfaces really are dark and ink really is light (the rule turned them over);
 *   4. the night file is exactly what the rule gives today;
 *   5. every text/background pair the CODE writes clears its floor by day and at night (ق-370);
 *   6. the stores have a value of their own for every role of the platform's (ق-482), so none
 *      reaches a store page from index.css — except Codiq's mark, which is Codiq's everywhere.
 *
 * 1 to 5 hold for both palettes: the platform's and the stores'.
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
  PALETTES,
  contrast,
  dayPalette,
  nightCss,
  nightPalette,
  oklchToRgb,
} from "../../tools/night-palette.mjs";

const blockOf = ({ from, day }) =>
  (day.exec(readFileSync(from, "utf8"))?.[1] ?? "").replace(/\/\*[\s\S]*?\*\//g, "");
const namesIn = (palette) => [...blockOf(palette).matchAll(/(--[a-z0-9-]+):/g)].map(([, n]) => n);

const drawn = PALETTES.map((palette) => {
  const day = dayPalette(palette);
  const night = nightPalette(day);
  assert.ok(day.size > 40, `${palette.from}: the day palette was read`);
  const hexes = [...blockOf(palette).matchAll(/(--codiq-[a-z-]+):\s*#/g)].map(([, name]) => name);
  for (const name of hexes) {
    if (KEEP.has(name)) assert.ok(!night.has(name), `${name} is never re-coloured at night`);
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
    "the hue is kept: the accent is still the same colour"
  );
  assert.equal(
    readFileSync(palette.out, "utf8"),
    nightCss(palette),
    `${palette.out} is stale — run node tools/night-palette.mjs`
  );
  return { from: palette.from, day, night };
});
const [{ day }] = drawn;

// 6. ق-482: a role the stores do not own would follow Codiq's colours.
const MARK = ["coin", "ink", "spark", "well"].map((part) => `--codiq-brand-${part}`);
const [platforms, stores] = PALETTES.map(namesIn);
assert.deepEqual(
  platforms.filter((name) => !stores.includes(name)).sort(),
  [...MARK].sort(),
  "a role of index.css has no line in theme-store.css"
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
const weak = [];
for (const [key, where] of screenPairs) {
  const [fg, , bg] = key.split(" ");
  const floor = SHAPES.has(fg.slice(11)) ? 3 : 4.5;
  for (const palette of drawn)
    for (const when of ["day", "night"]) {
      const colourOf = (name) => oklchToRgb((palette[when].get(name) ?? palette.day.get(name)).lch);
      const text = fg === "text-white" ? WHITE : colourOf(`--codiq-${fg.slice(11)}`);
      const ratio = contrast(text, colourOf(roleOf(bg)));
      if (ratio < floor)
        weak.push(`${palette.from}, ${when}: ${key} ${ratio.toFixed(2)} < ${floor} (${where[0]})`);
    }
}
assert.deepEqual(weak, [], `text the screens cannot read:\n  ${weak.join("\n  ")}`);

console.log(
  JSON.stringify({
    suite: "night-palette",
    status: "passed",
    colours: drawn.map(({ night }) => night.size),
    pairs: PAIRS.reduce((n, [, bgs]) => n + bgs.length, 0),
    screenPairs: screenPairs.size,
  })
);
