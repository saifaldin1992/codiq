/**
 * Ideas study م-2 — the store's colour and font, as «هوية متجري» saves them (modules/store-look).
 * Two columns on `stores`; the shades are derived on the client from the one colour
 * (shared/storefront/theme.ts). The public payload carries `theme` only when the store moved off
 * the platform's own look, so an untouched store's first request is what it was.
 */
import {
  DEFAULT_STORE_FONT,
  STORE_ACCENT,
  storePalette,
  type StoreFont,
} from "../../../shared/storefront/theme.js";
import { storeFeatureStopped } from "./entitlement/switches.js";

export const THEME_SELECT = { themeAccent: true, themeFont: true } as const;
type ThemeRow = { themeAccent: string | null; themeFont: string };
/** The store's colour as it is drawn: a shade deeper when white words would not read on it. */
export const drawnAccent = (accent: string | null | undefined) =>
  (accent && storePalette(accent)?.day["--codiq-accent"]) || STORE_ACCENT;

/** The look as the plan draws it: past its day, another font gives way to the first (ق-558). */
export async function storeTheme(storeId: string, row: ThemeRow) {
  if (row.themeFont === DEFAULT_STORE_FONT) return publicTheme(row);
  const stopped = await storeFeatureStopped(storeId, "themes");
  return publicTheme(stopped ? { ...row, themeFont: DEFAULT_STORE_FONT } : row);
}

export type PublicStoreTheme = { accent?: string; font?: StoreFont };

function publicTheme(row: ThemeRow): PublicStoreTheme | undefined {
  const theme: PublicStoreTheme = {
    ...(row.themeAccent ? { accent: row.themeAccent } : {}),
    ...(row.themeFont !== DEFAULT_STORE_FONT ? { font: row.themeFont as StoreFont } : {}),
  };
  return Object.keys(theme).length ? theme : undefined;
}
