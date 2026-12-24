/**
 * ق-283 — the night palette, derived by one rule from the day palette.
 *
 *   1. every day colour token has a night twin, except the brand mark and the scrim;
 *   2. every text/background pair the screens rely on clears its WCAG floor at night;
 *   3. surfaces really are dark and ink really is light (the rule turned them over);
 *   4. the night file is exactly what the rule gives today;
 *   5. every text/background pair the CODE writes clears its floor by day and at night (ق-370);
 *   6. the stores have a value of their own for every role of the platform's (ق-482), so none
 *      reaches a store page from index.css — except Codiq's mark, which is Codiq's everywhere;
 *   7. Codiq's day and night are the brand guide's (ق-485), and a field's edge is seen (3:1);
 *   8. the pictures the client ships are the originals: the logos and icons of docs/brand to the
 *      byte, and the menu's icons as `tools/section-icons.mjs` writes them.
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
  behindWords,
  contrast,
  dayPalette,
  nightCss,
  nightPalette,
  oklchToRgb,
} from "../../tools/night-palette.mjs";
import { current as menuIcons } from "../../tools/section-icons.mjs";

const blockOf = ({ from, day }) =>
  (day.exec(readFileSync(from, "utf8"))?.[1] ?? "").replace(/\/\*[\s\S]*?\*\//g, "");
const namesIn = (palette) => [...blockOf(palette).matchAll(/(--[a-z0-9-]+):/g)].map(([, n]) => n);

const drawn = PALETTES.map((palette) => {
  const day = dayPalette(palette);
  const night = nightPalette(day, palette.fixed);
  assert.ok(day.size > 40, `${palette.from}: the day palette was read`);
  const hexes = [...blockOf(palette).matchAll(/(--codiq-[a-z-]+):\s*#/g)].map(([, name]) => name);
  for (const name of hexes) {
    if (KEEP.has(name)) assert.ok(!night.has(name), `${name} is never re-coloured at night`);
    else assert.ok(night.has(name), `${name} has a night colour`);
  }

  const rgb = (name) => oklchToRgb(night.get(name).lch);
  for (const [fg, backgrounds, floor] of PAIRS)
    for (const bg of backgrounds) {
      if (!night.has(fg) || !night.has(bg)) continue; // a name for another role, or a role unused
      const ratio = contrast(rgb(fg), rgb(behindWords(night, bg)));
      assert.ok(ratio >= floor, `${fg} on ${bg} at night: ${ratio.toFixed(2)} < ${floor}`);
    }

  const L = (name) => night.get(name).lch[0];
  assert.ok(L("--codiq-surface") < 0.3 && L("--codiq-canvas") < 0.3, "night surfaces are dark");
  assert.ok(L("--codiq-text") > 0.8, "night ink is light");
  const turn = night.get("--codiq-accent").lch[2] - day.get("--codiq-accent").lch[2];
  assert.ok(Math.abs(turn) < (palette.fixed ? 10 : 1), "the accent keeps its hue at night");
  assert.equal(
    readFileSync(palette.out, "utf8"),
    nightCss(palette),
    `${palette.out} is stale — run node tools/night-palette.mjs`
  );
  // `initial`: a role of Codiq's own screens that no store page draws, such as the add button
  const without = [...blockOf(palette).matchAll(/(--codiq-[a-z-]+):\s*initial;/g)];
  return { from: palette.from, day, night, unused: new Set(without.map(([, name]) => name)) };
});
const [{ day, night: codiqNight }] = drawn;

// 7. ق-485: the brand guide 1.3, role by role: [day, night].
const GUIDE = {
  canvas: ["#f0f2fa", "#070b1f"],
  surface: ["#ffffff", "#121a3b"],
  text: ["#0b1338", "#ffffff"],
  "text-secondary": ["#454e75", "#bac3e6"],
  "text-muted": ["#626b8f", "#98a3cc"],
  border: ["#dde2f2", "#263160"],
  "accent-fill": ["#1450ff", "#2b5fff"],
  "accent-hover-fill": ["#0b3fe0", "#0b3fe0"],
  "accent-soft": ["#e5ecff", "#1b2a63"],
  "accent-on-soft": ["#0f3fd0", "#a9c0ff"],
  vivid: ["#12c76a", "#3df08f"],
  "on-vivid": ["#06210f", "#06210f"],
};
const written = ({ from, out }) =>
  [from, out].map((file) => {
    const lines = readFileSync(file, "utf8").matchAll(/\n {2}--codiq-([a-z-]+): (#[0-9a-f]+);/g);
    const values = new Map([...lines].map(([, role, value]) => [role, value]));
    return (role) => values.get(role);
  });
const [byDay, atNight] = written(PALETTES[0]);
for (const [role, [light, dark]] of Object.entries(GUIDE)) {
  assert.equal(byDay(role), light, `--codiq-${role} by day is the guide's`);
  assert.equal(atNight(role), dark, `--codiq-${role} at night is the guide's`);
}
assert.equal(atNight("phone-head"), "#1238c9", "a phone's top bar at night is the guide's");
assert.equal(byDay("card-line"), "#ffffff00", "a card has no line by day");
assert.equal(atNight("card-line"), GUIDE.border[1], "and has one at night");
for (const palette of [day, codiqNight]) {
  const rgb = (role) => oklchToRgb(palette.get(`--codiq-${role}`).lch);
  for (const page of ["canvas", "surface", "surface-sunken"]) {
    const seen = contrast(rgb("field-line"), rgb(page));
    assert.ok(seen >= 3, `a field's edge on ${page}: ${seen.toFixed(2)} < 3`);
  }
  for (const [words, fill] of [
    ["on-fill", "phone-head"],
    ["on-fill", "accent-hover-fill"],
    ["on-vivid", "vivid"],
  ])
    assert.ok(contrast(rgb(words), rgb(fill)) >= 4.5, `${words} is read on ${fill}`);
}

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
  for (const palette of drawn.filter(({ unused }) => !unused.has(roleOf(bg))))
    for (const when of ["day", "night"]) {
      const colourOf = (name) => oklchToRgb((palette[when].get(name) ?? palette.day.get(name)).lch);
      const text = fg === "text-white" ? WHITE : colourOf(`--codiq-${fg.slice(11)}`);
      const ratio = contrast(text, colourOf(behindWords(palette.day, roleOf(bg))));
      if (ratio < floor)
        weak.push(`${palette.from}, ${when}: ${key} ${ratio.toFixed(2)} < ${floor} (${where[0]})`);
    }
}
assert.deepEqual(weak, [], `text the screens cannot read:\n  ${weak.join("\n  ")}`);

const ORIGINALS = {
  "client/src/assets/brand/codiq-logo-arabic-small.svg": "codiq-logo-arabic-small.svg",
  "client/src/assets/brand/codiq-logo-arabic-small-on-dark.svg":
    "codiq-logo-arabic-small-on-dark.svg",
  "client/public/codiq-icon-small.svg": "codiq-icon-small.svg",
  "client/public/market-icon.svg": "codiq-icon.svg",
};
for (const [copy, original] of Object.entries(ORIGINALS))
  assert.ok(
    readFileSync(copy).equals(readFileSync(`docs/brand/${original}`)),
    `${copy} is docs/brand/${original}, unchanged (ق-463)`
  );
const icons = menuIcons();
assert.ok(icons.names.length > 20, "the menu's icon names were read");
assert.equal(icons.found, icons.wanted, "run: node tools/section-icons.mjs");

console.log(
  JSON.stringify({
    suite: "night-palette",
    status: "passed",
    colours: drawn.map(({ night }) => night.size),
    pairs: PAIRS.reduce((n, [, bgs]) => n + bgs.length, 0),
    screenPairs: screenPairs.size,
  })
);
