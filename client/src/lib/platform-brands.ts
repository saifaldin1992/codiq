/**
 * Ideas study ك-3 — the platform's brands, from the owner's side: a name, an address in the
 * market and a logo. Stores link their own brands to these.
 */
import { dashboardApi, dashboardFetch } from "@/lib/dashboard-api";
import type { PlatformBrandRef } from "@/lib/store-brands";

export type OwnerBrand = PlatformBrandRef & { linkedStores: number };
export type BrandInput = { name: string; slug: string };

export function fetchPlatformBrands(cursor: string | null) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return dashboardApi<{ brands: OwnerBrand[]; nextCursor: string | null }>(
    `/api/platform/brands${query}`
  );
}

export function addPlatformBrand(input: BrandInput) {
  return dashboardApi<{ brand: PlatformBrandRef }>(`/api/platform/brands`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function editPlatformBrand(brandId: string, input: BrandInput) {
  return dashboardApi<{ brand: PlatformBrandRef }>(
    `/api/platform/brands/${encodeURIComponent(brandId)}`,
    { method: "PUT", body: JSON.stringify(input) }
  );
}

export function deletePlatformBrand(brandId: string) {
  return dashboardApi<null>(`/api/platform/brands/${encodeURIComponent(brandId)}`, {
    method: "DELETE",
  });
}

export function uploadBrandLogo(brandId: string, image: File) {
  const form = new FormData();
  form.append("image", image);
  return dashboardFetch<{ brand: PlatformBrandRef }>(
    `/api/platform/brands/${encodeURIComponent(brandId)}/logo`,
    { method: "POST", body: form }
  );
}
