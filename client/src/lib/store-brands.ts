/**
 * Ideas study ك-3 — the store's brands, from the merchant's side. Each call takes the store's
 * API base (`/api/merchant/stores/<slug>`), which the catalog screens already hold.
 */
import { dashboardApi } from "@/lib/dashboard-api";

export type StoreBrand = { id: string; name: string; productCount: number };

export const storeApiBase = (storeSlug: string) =>
  `/api/merchant/stores/${encodeURIComponent(storeSlug)}`;

const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export async function fetchBrands(storeBase: string) {
  return (await dashboardApi<{ brands: StoreBrand[] }>(`${storeBase}/brands`)).brands;
}

export function addBrand(storeBase: string, name: string) {
  return dashboardApi<{ brand: StoreBrand }>(`${storeBase}/brands`, json("POST", { name }));
}

export function renameBrand(storeBase: string, brandId: string, name: string) {
  const url = `${storeBase}/brands/${encodeURIComponent(brandId)}`;
  return dashboardApi<{ brand: StoreBrand }>(url, json("PATCH", { name }));
}

export function removeBrand(storeBase: string, brandId: string) {
  return dashboardApi<null>(`${storeBase}/brands/${encodeURIComponent(brandId)}`, json("DELETE"));
}

/** `null` takes the product out of its brand. */
export function putProductBrand(storeBase: string, productId: string, brandId: string | null) {
  const url = `${storeBase}/catalog/products/${encodeURIComponent(productId)}/brand`;
  return dashboardApi<{ product: { id: string; brand: { id: string; name: string } | null } }>(
    url,
    json("PUT", { brandId })
  );
}
