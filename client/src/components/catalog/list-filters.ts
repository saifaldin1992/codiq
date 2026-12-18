/**
 * Ideas study ل-10 on the products list — what narrows it (one category, where the product stands
 * with the shop, low stock only) and what each card shows. The filters ride the API call, so they
 * narrow the whole store and not the page on screen.
 */
export const PRODUCT_FIELDS = ["photo", "pricing", "shelf", "stock"] as const;
export type ProductField = (typeof PRODUCT_FIELDS)[number];

export const PRODUCT_STATUSES = ["active", "draft", "hidden"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export type ProductFilters = { categoryId: string; status: ProductStatus | ""; lowStock: boolean };
export const NO_FILTERS: ProductFilters = { categoryId: "", status: "", lowStock: false };

/** The filters as query parameters, `&`-led so they follow `limit` and `q`. */
export function filtersQuery(filters: ProductFilters): string {
  const params = new URLSearchParams();
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.status) params.set("status", filters.status);
  if (filters.lowStock) params.set("lowStock", "true");
  const text = params.toString();
  return text ? `&${text}` : "";
}

/** How many things narrow the list: the search counts as one, like each filter. */
export function filterCount(filters: ProductFilters, query: string): number {
  return [query, filters.categoryId, filters.status, filters.lowStock].filter(Boolean).length;
}
