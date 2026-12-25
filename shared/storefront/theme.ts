/**
 * Ideas study م-2 — a store's own colour and font. The merchant picks ONE colour; every shade the
 * screens use is derived from it here, by one rule, so a shop can never end up with a button its
 * white label cannot be read on, or a night mode that was never thought about:
 *
 *   · the colour itself is darkened (in OKLCH, hue and chroma kept) until white text on it
 *     reaches 4.5:1 — the merchant's pink stays pink, a shade deeper if it must;
 *   · hover, the deep heading fill, the pale tint and the placeholder bar take fixed lightness
 *     steps from it, as the platform's own blue does;
 *   · night turns each lightness over by the platform's night rule (tools/night-palette.mjs):
 *     L(night) = 0.2 + (1 − L(day)) × 0.97.
 *
 * The font is one of a short list of Arabic families the storefront loads on demand. The server
 * stores the choice; the client derives and draws. The migration's CHECKs repeat both rules.
 */
export const STORE_FONTS = ["rubik", "cairo", "tajawal", "almarai"] as const;
export type StoreFont = (typeof STORE_FONTS)[number];
export const DEFAULT_STORE_FONT: StoreFont = "rubik";

/** The CSS family name of each store font; its faces are bundled (client/src/lib/store-theme). */
export const FONT_FAMILIES: Record<StoreFont, { family: string }> = {
  rubik: { family: '"Rubik"' },
  cairo: { family: '"Cairo"' },
  tajawal: { family: '"Tajawal"' },
  almarai: { family: '"Almarai"' },
};

export const HEX_COLOUR = /^#[0-9a-f]{6}$/;
export { STORE_ACCENT } from "./accent.js";

/** ق-509: the colours «هوية متجري» offers; null is the one every store starts with. */
export const STORE_SWATCHES = [
  { key: "default", accent: null },
  { key: "rose", accent: "#c2417a" },
  { key: "garden", accent: "#2f7d4f" },
  { key: "night", accent: "#3b3355" },
  { key: "sea", accent: "#1f6f8b" },
  { key: "clay", accent: "#b4532a" },
  { key: "sun", accent: "#f2c230" },
] as const satisfies readonly { key: string; accent: string | null }[];

type Rgb = [number, number, number];
type Lch = { l: number; c: number; h: number };

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function hexToLinear(hex: string): Rgb {
  const at = (i: number) => linear(parseInt(hex.slice(i, i + 2), 16) / 255);
  return [at(1), at(3), at(5)];
}

function linearToLch([r, g, b]: Rgb): Lch {
  const l1 = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m1 = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s1 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l1 + 0.793617785 * m1 - 0.0040720468 * s1;
  const A = 1.9779984951 * l1 - 2.428592205 * m1 + 0.4505937099 * s1;
  const B = 0.0259040371 * l1 + 0.7827717662 * m1 - 0.808675766 * s1;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function lchToLinear({ l, c, h }: Lch): Rgb {
  const A = c * Math.cos(h);
  const B = c * Math.sin(h);
  const l1 = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m1 = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s1 = (l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ];
}

/** Into the screen's gamut by giving up chroma, never lightness or hue. */
function inGamut(colour: Lch): Rgb {
  let chroma = colour.c;
  for (;;) {
    const rgb = lchToLinear({ ...colour, c: chroma });
    if (rgb.every((v) => v >= -0.0001 && v <= 1.0001) || chroma <= 0) return rgb;
    chroma = Math.max(0, chroma - 0.004);
  }
}

const toHex = (rgb: Rgb) =>
  "#" +
  rgb
    .map((v) => Math.round(gamma(Math.min(1, Math.max(0, v))) * 255))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");

const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** WCAG contrast of two colours. */
export function contrastOf(first: string, second: string) {
  const [a, b] = [first, second].map((hex) => luminance(hexToLinear(hex)) + 0.05);
  return Math.max(a, b) / Math.min(a, b);
}
/** The same hue at another lightness (0 to 1), with no more chroma than `most`. */
export function shadeOf(hex: string, light: (l: number) => number, most = 1) {
  const colour = linearToLch(hexToLinear(hex));
  return toHex(inGamut({ ...colour, l: light(colour.l), c: Math.min(colour.c, most) }));
}
/** WCAG contrast of white text on this colour. */
export const contrastWithWhite = (hex: string) => 1.05 / (luminance(hexToLinear(hex)) + 0.05);

const night = (colour: Lch): Lch => ({ ...colour, l: 0.2 + (1 - colour.l) * 0.97 });

/** The variables a store's colour sets, for day and for night; null for a malformed colour. */
export function storePalette(hex: string) {
  if (!HEX_COLOUR.test(hex)) return null;
  const base = linearToLch(hexToLinear(hex));
  let accent = base;
  while (contrastWithWhite(toHex(inGamut(accent))) < 4.5 && accent.l > 0.2)
    accent = { ...accent, l: accent.l - 0.01 };
  const shades: Record<string, Lch> = {
    "--codiq-accent": accent,
    "--codiq-accent-hover": { ...accent, l: accent.l - 0.06 },
    "--codiq-accent-strong": { ...accent, l: 0.32, c: Math.min(accent.c, 0.1) },
    "--codiq-accent-soft": { ...accent, l: 0.965, c: Math.min(accent.c * 0.25, 0.03) },
    "--codiq-accent-on-soft": { ...accent, l: accent.l - 0.06 },
    "--codiq-accent-tint": { ...accent, l: 0.88, c: Math.min(accent.c * 0.4, 0.05) },
    "--primary": accent,
    "--ring": accent,
    "--accent": { ...accent, l: 0.93, c: Math.min(accent.c * 0.2, 0.025) },
    "--accent-foreground": { ...accent, l: 0.34, c: Math.min(accent.c, 0.08) },
  };
  const draw = (pick: (colour: Lch) => Lch) =>
    Object.fromEntries(
      Object.entries(shades).map(([name, colour]) => [name, toHex(inGamut(pick(colour)))])
    );
  return { day: draw((colour) => colour), night: draw(night) };
}
