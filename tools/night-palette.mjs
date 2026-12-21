/**
 * المرحلة 21-ج (ق-283) — the night palette is DERIVED from the day palette, never drawn by hand.
 *
 * THE RULE, one for every colour: in OKLCH, keep the hue and the chroma and turn the lightness
 * over — L(night) = FLOOR + (1 − L(day)) × SPAN. A white card becomes a dark slate card (not
 * black: borders and shadows must still read on it), dark ink becomes pale ink, a pale tint
 * becomes a deep tint of the same hue, and a mid-tone (the accent blue, the status colours)
 * stays a mid-tone. Then ONE correction: where a pair the screens rely on would
 * fall under its WCAG contrast floor, the foreground is moved away from its background in
 * lightness, a step at a time, until it clears. Nothing else is tuned.
 *
 * Not turned over: the brand mark (its colours are relative to each other — `index.css` says
 * why), the scrim (already a dark overlay) and non-colours (`--radius`).
 *
 *   node tools/night-palette.mjs           write client/src/theme-night.css
 *   node tools/night-palette.mjs --check   fail when that file is not what the rule gives
 */
import { readFileSync, writeFileSync } from "node:fs";

const CSS = "client/src/index.css";
const OUT = "client/src/theme-night.css";
/** Never re-coloured at night: the brand mark, the deep panel and its words, the scrim. */
export const KEEP = new Set([
  "--codiq-brand-coin",
  "--codiq-brand-ink",
  "--codiq-brand-spark",
  "--codiq-brand-deep",
  "--codiq-brand-well",
  "--codiq-deep-positive",
  "--codiq-deep-caution",
  "--codiq-scrim",
]);
const FLOOR = 0.2;
const SPAN = 0.97;

// ---------------------------------------------------------------- colour maths (OKLab, Ottosson)
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
}

function rgbToOklch([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), (Math.atan2(bb, a) * 180) / Math.PI];
}

function oklchToLinear([L, C, H]) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Into sRGB: chroma is reduced until the colour fits, the hue and lightness are kept. */
export function oklchToRgb([L, C, H]) {
  let chroma = C;
  for (;;) {
    const lin = oklchToLinear([L, chroma, H]);
    if (lin.every((v) => v >= -1e-4 && v <= 1 + 1e-4) || chroma < 1e-3)
      return lin.map((v) => Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, v))))));
    chroma *= 0.95;
  }
}

const rgbToHex = (rgb) =>
  `#${rgb
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

/** WCAG 2 relative luminance and contrast ratio. */
const luminance = (rgb) => {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (x, y) => {
  const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (a + 0.05) / (b + 0.05);
};

// ---------------------------------------------------------------- reading the day palette
function parseValue(raw) {
  const value = raw.trim();
  if (/^#[0-9a-f]{3,6}$/i.test(value)) return { kind: "hex", lch: rgbToOklch(hexToRgb(value)) };
  const ok = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
  if (ok) return { kind: "oklch", lch: ok.slice(1).map(Number) };
  return null;
}

export function dayPalette(css) {
  const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
  const out = new Map();
  for (const match of root.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    const parsed = parseValue(match[2]);
    if (parsed && !KEEP.has(match[1])) out.set(match[1], parsed);
  }
  return out;
}

// ---------------------------------------------------------------- the rule
/** Foreground → the backgrounds it is read on, and the floor it must clear there. */
export const PAIRS = [
  ["--codiq-text", ["--codiq-canvas", "--codiq-surface", "--codiq-surface-sunken"], 7],
  ["--codiq-text-secondary", ["--codiq-canvas", "--codiq-surface", "--codiq-surface-sunken"], 4.5],
  [
    "--codiq-text-muted",
    ["--codiq-surface", "--codiq-surface-sunken", "--codiq-canvas", "--codiq-neutral-soft"],
    4.5,
  ],
  ["--codiq-accent", ["--codiq-surface", "--codiq-canvas"], 4.5],
  ["--codiq-accent-on-soft", ["--codiq-accent-soft"], 4.5],
  // ق-370: words on a solid fill — white by day, turned dark at night by the rule.
  [
    "--codiq-on-fill",
    [
      "--codiq-accent",
      "--codiq-accent-strong",
      "--codiq-success",
      "--codiq-danger",
      "--codiq-highlight",
    ],
    4.5,
  ],
  ["--codiq-accent-strong", ["--codiq-surface"], 4.5],
  ["--codiq-success", ["--codiq-surface", "--codiq-success-soft"], 4.5],
  ["--codiq-danger", ["--codiq-surface", "--codiq-danger-soft"], 4.5],
  ["--codiq-danger-on-soft", ["--codiq-danger-soft"], 4.5],
  ["--codiq-warning", ["--codiq-surface", "--codiq-warning-soft"], 4.5],
  ["--codiq-highlight", ["--codiq-surface"], 4.5],
  ["--codiq-highlight-strong", ["--codiq-surface", "--codiq-highlight-soft"], 4.5],
  ["--codiq-negative", ["--codiq-surface"], 4.5],
  // Shapes, not words: WCAG 1.4.11 asks 3:1 of a meaningful graphic.
  ["--codiq-rating", ["--codiq-surface"], 3],
  ["--codiq-favourite", ["--codiq-surface"], 3],
  ["--codiq-negative-icon", ["--codiq-surface"], 3],
  ["--foreground", ["--background", "--card", "--popover"], 7],
  ["--muted-foreground", ["--background", "--muted", "--card"], 4.5],
  ["--primary", ["--background", "--card"], 3],
];

export function nightPalette(day) {
  const night = new Map();
  for (const [name, { kind, lch }] of day) {
    const [L, C, H] = lch;
    night.set(name, { kind, lch: [Math.min(0.98, FLOOR + (1 - L) * SPAN), C, H] });
  }
  const rgb = (name) => oklchToRgb(night.get(name).lch);
  for (const [fg, backgrounds, floor] of PAIRS) {
    if (!night.has(fg)) continue;
    for (let step = 0; step < 60; step += 1) {
      const worst = Math.min(
        ...backgrounds.filter((b) => night.has(b)).map((b) => contrast(rgb(fg), rgb(b)))
      );
      if (worst >= floor) break;
      const [L, C, H] = night.get(fg).lch;
      night.set(fg, { ...night.get(fg), lch: [Math.min(0.99, L + 0.01), C, H] });
    }
  }
  return night;
}

const format = ({ kind, lch }) =>
  kind === "hex"
    ? rgbToHex(oklchToRgb(lch))
    : `oklch(${lch[0].toFixed(3)} ${lch[1].toFixed(3)} ${lch[2].toFixed(0)})`;

export function nightCss(css) {
  const night = nightPalette(dayPalette(css));
  const lines = [...night].map(([name, value]) => `  ${name}: ${format(value)};`);
  return [
    "/* GENERATED by tools/night-palette.mjs from the :root palette in index.css (ق-283).",
    " * Do not edit: change a day colour and run `node tools/night-palette.mjs`. */",
    // :root.dark, not .dark — the :root block is read after this file and would win a tie.
    ":root.dark {",
    "  color-scheme: dark;",
    ...lines,
    "}",
    "",
  ].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const expected = nightCss(readFileSync(CSS, "utf8"));
  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(OUT, "utf8");
    } catch {
      /* missing reads as stale */
    }
    if (current !== expected) {
      console.error(`✗ ${OUT} is not what the rule gives — run node tools/night-palette.mjs`);
      process.exit(1);
    }
    console.log(JSON.stringify({ suite: "night-palette", status: "passed" }));
  } else {
    writeFileSync(OUT, expected);
    console.log(JSON.stringify({ written: OUT, colours: expected.split("\n").length - 7 }));
  }
}
