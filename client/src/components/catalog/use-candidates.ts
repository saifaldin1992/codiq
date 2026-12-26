/** ك-9 — the products the picker offers, for the search and the category it is on. */
import { useCallback, useEffect, useState } from "react";
import { dashboardApi, failureText } from "@/lib/dashboard-api";

export type PickedProduct = { id: string; name: string; sku?: string; isActive: boolean };
export type Category = { id: string; name: string };

function useCategories(slug: string, open: boolean) {
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    if (!open) return;
    dashboardApi<{ categories: Category[] }>(`/api/merchant/stores/${slug}/catalog/categories`)
      .then((body) => setCategories(body.categories))
      .catch(() => setCategories([]));
  }, [open, slug]);
  return categories;
}

type Page = { products: PickedProduct[]; nextCursor: string | null };

/**
 * The store's products for the current search and category, newest first, twenty at a time;
 * «المزيد» follows the cursor, so a large category is never cut at its first page.
 */
type Shop = { storeSlug: string; open: boolean };

export function useCandidates({ storeSlug, open }: Shop, query: string, categoryId: string) {
  const [found, setFound] = useState<PickedProduct[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const slug = encodeURIComponent(storeSlug);
  const categories = useCategories(slug, open);
  const fetchPage = useCallback(
    (after: string | null) => {
      const params = new URLSearchParams({ limit: "20" });
      const needle = query.trim();
      if (needle.length >= 2) params.set("q", needle);
      if (categoryId) params.set("categoryId", categoryId);
      if (after) params.set("cursor", after);
      return dashboardApi<Page>(`/api/merchant/stores/${slug}/catalog/products?${params}`);
    },
    [slug, query, categoryId]
  );
  useEffect(() => {
    if (!open) return;
    let live = true;
    const timer = window.setTimeout(() => {
      fetchPage(null)
        .then((page) => live && (setFound(page.products), setCursor(page.nextCursor), setWhy(null)))
        .catch((error) => live && (setFound([]), setCursor(null), setWhy(failureText(error))));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [open, fetchPage]);
  const more = () =>
    cursor &&
    void fetchPage(cursor)
      .then((page) => {
        setFound((shown) => [...shown, ...page.products]);
        setCursor(page.nextCursor);
        setWhy(null);
      })
      .catch((error) => setWhy(failureText(error)));
  return { found, why, categories, more: cursor ? more : null };
}
