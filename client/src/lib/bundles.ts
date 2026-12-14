/**
 * Ideas study م-4 — bundles: several products for one price, behind one link. The merchant's
 * calls take the store's slug; the shopper's read the bundle page and the saving the current
 * cart holds — priced by the server from the cart, never from this side.
 */
import { dashboardApi } from "@/lib/dashboard-api";
import { storefrontRequest } from "@/lib/storefront-api";

type BundleItem = {
  variantId: string;
  variantName: string | null;
  productId: string;
  productName: string;
  imageId: string | null;
  quantity: number;
  unitPriceIqd: number;
};

export type StoreBundle = {
  id: string;
  name: string;
  description: string | null;
  priceIqd: number;
  isActive: boolean;
  listTotalIqd: number;
  savingIqd: number;
  items: (BundleItem & { onSale: boolean })[];
};

export type ShopperBundle = Omit<StoreBundle, "isActive" | "items"> & {
  items: (BundleItem & { isAvailable: boolean })[];
};

export type BundleDraft = {
  name: string;
  description: string | null;
  priceIqd: number;
  isActive: boolean;
  items: { variantId: string; quantity: number }[];
};

export type CartBundles = {
  bundles: { bundleId: string; name: string; count: number; discountIqd: number }[];
  totalIqd: number;
};

const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
export async function fetchBundles(storeSlug: string) {
  const listUrl = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/bundles`;
  return (await dashboardApi<{ bundles: StoreBundle[] }>(listUrl)).bundles;
}

export function saveBundle(storeSlug: string, bundleId: string | null, draft: BundleDraft) {
  const listUrl = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/bundles`;
  if (!bundleId) return dashboardApi<{ bundle: StoreBundle }>(listUrl, json("POST", draft));
  const url = `${listUrl}/${encodeURIComponent(bundleId)}`;
  return dashboardApi<{ bundle: StoreBundle }>(url, json("PUT", draft));
}

export function removeBundle(storeSlug: string, bundleId: string) {
  const listUrl = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/bundles`;
  return dashboardApi<null>(`${listUrl}/${encodeURIComponent(bundleId)}`, json("DELETE"));
}

/** The link a merchant shares: the bundle's page in his store. */
export const bundlePagePath = (storeSlug: string, bundleId: string) =>
  `/store/${encodeURIComponent(storeSlug)}/bundles/${encodeURIComponent(bundleId)}`;

export async function fetchShopperBundle(slug: string, bundleId: string) {
  const url = `/api/store/${encodeURIComponent(slug)}/bundles/${encodeURIComponent(bundleId)}`;
  return (await storefrontRequest<{ bundle: ShopperBundle }>(url)).bundle;
}

export function fetchCartBundles(slug: string) {
  return storefrontRequest<CartBundles>(`/api/store/${encodeURIComponent(slug)}/cart/bundles`);
}
