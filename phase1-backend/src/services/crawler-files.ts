/**
 * The files a crawler reads before any page: robots.txt and the sitemaps. Real files; serving the
 * app's HTML here told every crawler the file was a page (ق-104).
 */
import { prisma } from "../db/prisma.js";
import { dbForStore } from "../db/tenant-router.js";
import { escapeHtml, storeUrlOf } from "./storefront-seo.service.js";

/** One file names at most fifty thousand addresses. */
const MOST = 45_000;

/**
 * The dashboards are behind sessions and carry nothing a crawler should index. The one part of the
 * API that is open is a store's own (ق-507): a crawler draws the store's page from it, and opens
 * the picture of a shared link there. The longest line wins, so it stands against «/api/».
 */
export function robotsTxt(origin: string): string {
  return [
    "User-agent: *",
    "Disallow: /platform/",
    "Disallow: /merchant/",
    "Disallow: /staff/",
    "Disallow: /api/",
    "Allow: /api/store/",
    "Allow: /",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

type Entry = { address: string; changed?: Date };

function file(kind: "urlset" | "sitemapindex", entries: Entry[]): string {
  const tag = kind === "urlset" ? "url" : "sitemap";
  const lines = entries.map(({ address, changed }) => {
    const when = changed ? `<lastmod>${changed.toISOString()}</lastmod>` : "";
    return `<${tag}><loc>${escapeHtml(address)}</loc>${when}</${tag}>`;
  });
  const open = `<${kind} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${open}\n${lines.join("\n")}\n</${kind}>\n`;
}

/**
 * ق-507 — an index: the platform's own pages, then each store's sitemap, which names its products.
 * A store its merchant keeps out of search (ق-286) is not advertised to crawlers.
 */
export async function sitemapXml(origin: string): Promise<string> {
  const stores = await prisma.store.findMany({
    where: { isActive: true, searchIndexingEnabled: true },
    select: { slug: true, customDomain: true },
    orderBy: { createdAt: "asc" },
    take: MOST,
  });
  return file("sitemapindex", [
    { address: `${origin}/sitemap-pages.xml` },
    ...stores.map((store) => ({ address: `${storeUrlOf(store, origin)}/sitemap.xml` })),
  ]);
}

const PLATFORM_PAGES = ["/", "/pricing", "/legal/terms", "/legal/privacy", "/legal/merchant-terms"];

/** The pages Codiq writes for everyone; the market among them once it is open (ق-545). */
export const pagesSitemapXml = (origin: string, marketOpen: boolean): string =>
  file(
    "urlset",
    [...PLATFORM_PAGES, ...(marketOpen ? ["/market"] : [])].map((path) => ({
      address: `${origin}${path}`,
    }))
  );

/** A store's own products, so a catalogue is crawlable without a giant index. */
export async function storeSitemapXml(slug: string, origin: string): Promise<string | null> {
  const store = await prisma.store.findFirst({
    where: { slug, isActive: true, searchIndexingEnabled: true },
    select: { id: true, slug: true, customDomain: true },
  });
  if (!store) return null;
  const db = await dbForStore(store.id);
  const products = await db.product.findMany({
    where: { storeId: store.id, deletedAt: null, isActive: true },
    select: { id: true, updatedAt: true },
    orderBy: { createdAt: "asc" },
    take: MOST,
  });
  const home = storeUrlOf(store, origin);
  return file("urlset", [
    { address: home },
    ...products.map(({ id, updatedAt }) => ({
      address: `${home}/products/${id}`,
      changed: updatedAt,
    })),
  ]);
}
