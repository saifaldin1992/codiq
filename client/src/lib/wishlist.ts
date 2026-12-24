/** ق-483 — the ♥'s two questions: is this one saved, and where a guest signs in to save it. */
import type { WishlistItem } from "./storefront-rows";
import { storefrontRequest } from "./storefront-request";

/** The most a wishlist holds (WISHLIST_LIMIT in wishlist.service.ts): one page is all of it. */
const WHOLE_LIST = 200;

export async function isSaved(slug: string, variantId: string): Promise<boolean> {
  const url = `/api/store/${encodeURIComponent(slug)}/account/wishlist?limit=${WHOLE_LIST}`;
  const { items } = await storefrontRequest<{ items: WishlistItem[] }>(url);
  return items.some((item) => item.variantId === variantId);
}

/** The sign-in page, which comes back to `here` afterwards. */
export const signInFor = (slug: string, here: string) =>
  `/store/${slug}/account/login?returnTo=${encodeURIComponent(here)}`;
