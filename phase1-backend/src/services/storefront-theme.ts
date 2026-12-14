/**
 * Ideas study م-2 — the store's colour and font, as «واجهة المتجر» stores and shows them. Two
 * columns on `stores`; the shades are derived on the client from the one colour
 * (shared/storefront/theme.ts). The public payload carries `theme` only when the store moved off
 * the platform's own look, so an untouched store's first request is what it was.
 */
import type { Prisma } from "@prisma/client";
import { DEFAULT_STORE_FONT, type StoreFont } from "../../../shared/storefront/theme.js";
import type { UpdateStorefrontSettingsInput } from "../http/schemas/storefront-config.schema.js";

export const THEME_SELECT = { themeAccent: true, themeFont: true } as const;
type ThemeRow = { themeAccent: string | null; themeFont: string };
export type PublicStoreTheme = { accent?: string; font?: StoreFont };

export const themeSettings = (row: ThemeRow) => ({
  themeAccent: row.themeAccent,
  themeFont: row.themeFont as StoreFont,
});

export function themeUpdate(input: UpdateStorefrontSettingsInput): Prisma.StoreUpdateInput {
  return {
    ...(input.themeAccent !== undefined ? { themeAccent: input.themeAccent } : {}),
    ...(input.themeFont !== undefined ? { themeFont: input.themeFont } : {}),
  };
}

export function publicTheme(row: ThemeRow): PublicStoreTheme | undefined {
  const theme: PublicStoreTheme = {
    ...(row.themeAccent ? { accent: row.themeAccent } : {}),
    ...(row.themeFont !== DEFAULT_STORE_FONT ? { font: row.themeFont as StoreFont } : {}),
  };
  return Object.keys(theme).length ? theme : undefined;
}
