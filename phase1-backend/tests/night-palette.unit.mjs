/**
 * ق-283 — the night palette, derived by one rule from the day palette.
 *
 *   1. every day colour token has a night twin, except the brand mark and the scrim;
 *   2. every text/background pair the screens rely on clears its WCAG floor at night;
 *   3. surfaces really are dark and ink really is light (the rule turned them over);
 *   4. client/src/theme-night.css is exactly what the rule gives today.
 *
 * Run: pnpm night:test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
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

const rootNames = [...(/:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "").matchAll(/(--codiq-[a-z-]+):\s*#/g)]
  .map((match) => match[1]);
const kept = [
  "--codiq-brand-coin",
  "--codiq-brand-ink",
  "--codiq-brand-spark",
  "--codiq-brand-deep",
  "--codiq-brand-well",
  "--codiq-scrim",
];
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

console.log(
  JSON.stringify({
    suite: "night-palette",
    status: "passed",
    colours: night.size,
    pairs: PAIRS.reduce((n, [, bgs]) => n + bgs.length, 0),
  })
);
