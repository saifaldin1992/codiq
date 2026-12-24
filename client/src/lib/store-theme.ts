/**
 * Ideas study م-2 — drawing a store's colour and font: the CSS a store's choice becomes, and the
 * font's faces, fetched once and only when a store uses it, from this origin (ق-326).
 * Shared by the storefront (on the whole document) and the merchant's preview (its phone frame).
 */
import { FONT_FAMILIES, storePalette, type StoreFont } from "@shared/storefront/theme";

const FALLBACK = '"Rubik", "Noto Sans Arabic", system-ui, sans-serif';

export const fontStack = (font: StoreFont) => `${FONT_FAMILIES[font].family}, ${FALLBACK}`;

/** The variables a colour sets, as a CSS block body; "" when there is no colour to set. */
export function paletteDeclarations(accent: string | undefined | null, time: "day" | "night") {
  const palette = accent ? storePalette(accent) : null;
  if (!palette) return "";
  return Object.entries(palette[time])
    .map(([name, value]) => `${name}: ${value};`)
    .join(" ");
}

/** The colours by day and by night, and the font — above the stores' own palette (ق-482). */
export function themeStylesheet(theme: { accent?: string; font?: StoreFont }) {
  const font = theme.font ? `--font-sans: ${fontStack(theme.font)};` : "";
  return [
    `html:root.store-colours:not(.dark) { ${paletteDeclarations(theme.accent, "day")} ${font} }`,
    `html:root.store-colours.dark { ${paletteDeclarations(theme.accent, "night")} ${font} }`,
  ].join("\n");
}

/**
 * ق-326: each store font is bundled as its own lazy chunk — 400, 600 and 700 where the family
 * has them (Tajawal and Almarai stop at 400 and 700; a 600 is drawn with 700). The platform's
 * own (rubik) is already loaded by src/fonts.ts.
 */
const STORE_FONT_FACES: Record<Exclude<StoreFont, "rubik">, () => Promise<unknown>> = {
  cairo: () =>
    Promise.all([
      import("@fontsource/cairo/arabic-400.css"),
      import("@fontsource/cairo/arabic-600.css"),
      import("@fontsource/cairo/arabic-700.css"),
    ]),
  tajawal: () =>
    Promise.all([
      import("@fontsource/tajawal/arabic-400.css"),
      import("@fontsource/tajawal/arabic-700.css"),
    ]),
  almarai: () =>
    Promise.all([
      import("@fontsource/almarai/arabic-400.css"),
      import("@fontsource/almarai/arabic-700.css"),
    ]),
};
const requested = new Set<StoreFont>();

/** Adds the font's faces once. */
export function loadStoreFont(font: StoreFont) {
  if (font === "rubik" || typeof document === "undefined" || requested.has(font)) return;
  requested.add(font);
  void STORE_FONT_FACES[font]().catch(() => requested.delete(font));
}
