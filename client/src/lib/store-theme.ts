/**
 * Ideas study م-2 — drawing a store's colour and font: the CSS a store's choice becomes, and the
 * font's stylesheet, fetched once and only when a store uses it. Shared by the storefront (on the
 * whole document) and the merchant's preview (on its phone frame only).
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

/** The colours by day and by night, and the font — above the platform's own palette. */
export function themeStylesheet(theme: { accent?: string; font?: StoreFont }) {
  const font = theme.font ? `--font-sans: ${fontStack(theme.font)};` : "";
  return [
    `html:root:not(.dark) { ${paletteDeclarations(theme.accent, "day")} ${font} }`,
    `html:root.dark { ${paletteDeclarations(theme.accent, "night")} ${font} }`,
  ].join("\n");
}

/** Adds the font's Google stylesheet once; the platform's own (rubik) is already loaded. */
export function loadStoreFont(font: StoreFont) {
  if (font === "rubik" || typeof document === "undefined") return;
  const id = `store-font-${font}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${FONT_FAMILIES[font].google}&display=swap`;
  document.head.appendChild(link);
}
