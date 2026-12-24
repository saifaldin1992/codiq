/**
 * Ideas study م-2 — one colour in, every shade out, by one rule.
 *
 *   1. White text on the store's colour reads at 4.5:1 or better — a pale colour is deepened
 *      until it does; one that already does is left as it was.
 *   2. Hue survives: the merchant's pink is still a pink.
 *   3. Night is derived, not copied: a pale tint by day is a deep tint by night.
 *   4. A malformed colour gives nothing to draw.
 *   5. Every ready look names a colour the rule accepts and a font the list knows.
 *   6. The colour of a store that chose none is the one its stylesheet draws, and it is the
 *      stores' own (ق-482): the platform's stylesheet is not read for it.
 *
 * Run: pnpm store-theme:unit
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const theme = await import("../../shared/storefront/theme.ts");
const { storePalette, contrastWithWhite, STORE_THEME_PRESETS, STORE_FONTS } = theme;
const { HEX_COLOUR, STORE_ACCENT } = theme;

const hue = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

// 1. readable white labels, whatever the merchant picked
for (const picked of ["#1e6fdb", "#ffd400", "#f5f5f5", "#c2417a", "#00ff00", "#111111"]) {
  const palette = storePalette(picked);
  assert.ok(palette, picked);
  const accent = palette.day["--codiq-accent"];
  assert.match(accent, HEX_COLOUR);
  assert.ok(contrastWithWhite(accent) >= 4.5, `${picked} → ${accent} reads under 4.5:1`);
}
assert.equal(
  storePalette("#123a6b").day["--codiq-accent"],
  "#123a6b",
  "a colour white already reads on is kept as it is"
);

// 2. the hue is the merchant's
const pink = storePalette("#ff69b4").day["--codiq-accent"];
assert.ok(Math.abs(hue(pink) - hue("#ff69b4")) < 12, `pink drifted to ${pink}`);

// 3. night turns the lightness over
const { day, night } = storePalette("#c2417a");
const lightness = (hex) => {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (Math.max(...v) + Math.min(...v)) / 2;
};
assert.ok(lightness(day["--codiq-accent-soft"]) > 220, "the soft tint is pale by day");
assert.ok(lightness(night["--codiq-accent-soft"]) < 80, "…and deep by night");
assert.ok(lightness(night["--codiq-accent-strong"]) > lightness(day["--codiq-accent-strong"]));

// 4. nothing for a malformed colour
for (const bad of ["red", "#fff", "#GGGGGG", "1e6fdb", "#1E6FDB"])
  assert.equal(storePalette(bad), null);

// 5. the ready looks
for (const preset of STORE_THEME_PRESETS) {
  assert.ok(STORE_FONTS.includes(preset.font), preset.key);
  if (preset.accent !== null) assert.ok(storePalette(preset.accent), preset.key);
}

// 6. the store's own colour, as the stores' stylesheet has it
const css = readFileSync(new URL("../../client/src/theme-store.css", import.meta.url), "utf8");
assert.equal(css.match(/--codiq-accent:\s*(#[0-9a-f]{6});/i)?.[1].toLowerCase(), STORE_ACCENT);

console.log(JSON.stringify({ suite: "store-theme-unit", status: "passed" }));
