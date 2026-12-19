/**
 * ت-7 — one store as an app on the shopper's phone. The manifest is built from what the
 * storefront already shows (its name, logo and accent), and it carries nothing of the
 * platform's: a merchant's app is the merchant's. The icon that always exists is the
 * store's first letter on its own colour, so a store with no logo still installs.
 */
import { prisma } from "../db/prisma.js";
import { logoUrl } from "./storefront-config.service.js";
import type { PublicStoreTheme } from "./storefront-theme.js";

/** The platform's blue — what a store that never chose a colour is drawn in. */
const DEFAULT_ACCENT = "#1E6FDB";

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

type ManifestSource = { name: string; logoUrl?: string; theme?: PublicStoreTheme };

/** The three things an installed app shows: one row, none of the storefront's lists. */
export async function storeAppFace(storeId: string): Promise<ManifestSource> {
  const row = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { name: true, slug: true, logoObjectKey: true, themeAccent: true },
  });
  return {
    name: row.name,
    ...(row.logoObjectKey ? { logoUrl: logoUrl(row.slug, row.logoObjectKey) } : {}),
    ...(row.themeAccent ? { theme: { accent: row.themeAccent } } : {}),
  };
}

export function storeWebManifest(slug: string, config: ManifestSource) {
  const home = `/store/${encodeURIComponent(slug)}`;
  const accent = config.theme?.accent ?? DEFAULT_ACCENT;
  const logo = config.logoUrl ? [{ src: config.logoUrl, sizes: "any", purpose: "any" }] : [];
  return {
    name: config.name,
    short_name: Array.from(config.name.trim()).slice(0, 12).join(""),
    lang: "ar",
    dir: "rtl",
    start_url: home,
    scope: home,
    display: "standalone",
    theme_color: accent,
    background_color: "#ffffff",
    icons: [
      ...logo,
      { src: `/api${home}/icon.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}

export function storeIconSvg(config: Pick<ManifestSource, "name" | "theme">): string {
  const accent = config.theme?.accent ?? DEFAULT_ACCENT;
  const letter = escapeXml(Array.from(config.name.trim())[0] ?? "?");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">` +
    `<rect width="512" height="512" rx="112" fill="${escapeXml(accent)}"/>` +
    `<text x="256" y="256" dy="0.35em" text-anchor="middle" font-size="280" ` +
    `font-family="system-ui, sans-serif" font-weight="700" fill="#ffffff">${letter}</text>` +
    `</svg>`
  );
}
