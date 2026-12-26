/**
 * Ideas study ك-3 — the store's brands, from the merchant's side. Each call takes the store's
 * API base (`/api/merchant/stores/<slug>`), which the catalog screens already hold.
 */
import type { BrandAgencyState } from "@shared/storefront/brand-agency";
import { dashboardApi, dashboardFetch } from "@/lib/dashboard-api";

/** ك-3: a brand the platform keeps, with its page in the market (`/brand/<slug>`). */
export type PlatformBrandRef = { id: string; slug: string; name: string; logoUrl: string | null };

export type StoreBrand = {
  id: string;
  name: string;
  productCount: number;
  /** The platform's brand this one is linked to, and — while unlinked — one named like it. */
  platformBrand: PlatformBrandRef | null;
  suggestion: PlatformBrandRef | null;
  agency: BrandAgencyState; // ق-538
};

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

/** ق-538: one photo of the paper, and the last day it holds. */
export function sendAgencyPaper(
  storeBase: string,
  brandId: string,
  { image, endsOn }: { image: File; endsOn: string }
) {
  const form = new FormData();
  form.append("endsOn", endsOn);
  form.append("image", image);
  const url = `${storeBase}/brands/${encodeURIComponent(brandId)}/agency`;
  return dashboardFetch<{ sent: true }>(url, { method: "POST", body: form });
}

/** `null` takes the product out of its brand. */
export function putProductBrand(storeBase: string, productId: string, brandId: string | null) {
  const url = `${storeBase}/catalog/products/${encodeURIComponent(productId)}/brand`;
  return dashboardApi<{ product: { id: string; brand: { id: string; name: string } | null } }>(
    url,
    json("PUT", { brandId })
  );
}

/** `null` unlinks the store's brand from the platform's. */
export function linkPlatformBrand(
  storeBase: string,
  brandId: string,
  platformBrandId: string | null
) {
  const url = `${storeBase}/brands/${encodeURIComponent(brandId)}/platform-brand`;
  return dashboardApi<{ brand: { id: string } }>(url, json("PUT", { platformBrandId }));
}

/** The platform's brands whose name holds these letters, at most ten. */
export async function searchPlatformBrands(storeBase: string, q: string) {
  const url = `${storeBase}/platform-brands?q=${encodeURIComponent(q)}`;
  return (await dashboardApi<{ brands: PlatformBrandRef[] }>(url)).brands;
}
