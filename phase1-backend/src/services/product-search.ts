import { mergeSearchPages, searchEngine } from "./search/index.js";

/**
 * PG-6 (ق-74): how many ranked matches `q` narrows the catalog to.
 *
 * This is what kills the browser-side cap the catalog screen had then
 * (`ProductCatalogManager.tsx`, now `components/catalog/`),
 * which loaded the first 100 products and filtered THOSE — so product 101
 * onward was reported as «no results», and the command palette's own deep link
 * (`?q=<sku>`) landed on a page that filtered its own hit away. The search now
 * runs over every product in the store; the cap below is on the ANSWER, not on
 * the haystack.
 */
const SEARCH_ID_CAP = 200;

/** The products named by `q`; `capped` when more of them match than the list will show (ق-546). */
export async function searchedProducts(storeId: string, q: unknown) {
  const needle = typeof q === "string" ? q.trim() : "";
  if (!needle) return undefined;
  // Two single-column statements, never one `name OR sku`: the planner refuses
  // a BitmapOr across columns and falls back to a sequential scan (39.4 ms vs
  // 1.0 ms, measured on 8,013 products — migration 20260827190000, lines 33-40).
  const pages = await Promise.all([
    searchEngine.search("products.name", { storeId, needle, limit: SEARCH_ID_CAP }),
    searchEngine.search("products.sku", { storeId, needle, limit: SEARCH_ID_CAP }),
  ]);
  const { hits, hasMore } = mergeSearchPages(pages, SEARCH_ID_CAP);
  return { ids: hits.map((hit) => hit.id), capped: hasMore };
}

/** Their ids alone, for every list that searches them; undefined: nothing was asked. */
export const matchingProductIds = async (storeId: string, q: unknown) =>
  (await searchedProducts(storeId, q))?.ids;
