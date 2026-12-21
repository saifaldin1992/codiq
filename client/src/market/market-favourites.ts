/**
 * Marketplace M7 — the hearts. One shared set of saved product ids and
 * followed store slugs for the page, filled in batches as cards appear
 * (at most 48 ids per request), changed optimistically on tap.
 */
import { useEffect, useSyncExternalStore } from "react";
import { accountCall, shopperNow, useShopper } from "./market-shopper";

const products = new Map<string, boolean>();
const stores = new Map<string, boolean>();
const listeners = new Set<() => void>();
let version = 0;
const pending = { products: new Set<string>(), stores: new Set<string>() };
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function changed() {
  version += 1;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function flush() {
  flushTimer = null;
  const productIds = Array.from(pending.products).slice(0, 48);
  const storeSlugs = Array.from(pending.stores).slice(0, 48);
  productIds.forEach((id) => pending.products.delete(id));
  storeSlugs.forEach((slug) => pending.stores.delete(slug));
  if (!productIds.length && !storeSlugs.length) return;
  const search = new URLSearchParams();
  if (productIds.length) search.set("products", productIds.join(","));
  if (storeSlugs.length) search.set("stores", storeSlugs.join(","));
  void accountCall<{ products: string[]; stores: string[] }>(
    `/api/market/favourites/flags?${search.toString()}`
  )
    .then((flags) => {
      // Known by now means he tapped it since it was asked: his tap is the newer word.
      for (const id of productIds)
        if (!products.has(id)) products.set(id, flags.products.includes(id));
      for (const slug of storeSlugs)
        if (!stores.has(slug)) stores.set(slug, flags.stores.includes(slug));
      changed();
    })
    .catch(() => undefined);
  if (pending.products.size || pending.stores.size) flushTimer = setTimeout(flush, 0);
}

export function askFor(kind: "products" | "stores", key: string) {
  const known = kind === "products" ? products : stores;
  if (known.has(key)) return;
  pending[kind].add(key);
  flushTimer ??= setTimeout(flush, 30);
}

let owner: string | null = null;

/** Another account (or none): the answers were his, not this one's. */
function belongTo(id: string | null) {
  if (id === owner) return;
  owner = id;
  products.clear();
  stores.clear();
  pending.products.clear();
  pending.stores.clear();
}

/** The answer on screen now (the hook, and tests). */
export function flagNow(kind: "products" | "stores", key: string): boolean {
  return Boolean((kind === "products" ? products : stores).get(key));
}

function useFlag(kind: "products" | "stores", key: string): boolean {
  const { shopper } = useShopper();
  belongTo(shopper?.id ?? null);
  useEffect(() => {
    if (shopper) askFor(kind, key);
  }, [shopper, kind, key]);
  useSyncExternalStore(subscribe, () => version);
  return Boolean(shopper) && flagNow(kind, key);
}

export const useIsFavourite = (productId: string) => useFlag("products", productId);
export const useIsFollowing = (storeSlug: string) => useFlag("stores", storeSlug);

export async function toggleFavourite(productId: string, on: boolean) {
  belongTo(shopperNow().shopper?.id ?? null);
  products.set(productId, on);
  changed();
  try {
    await accountCall(`/api/market/favourites/products/${encodeURIComponent(productId)}`, {
      method: on ? "PUT" : "DELETE",
    });
  } catch (error) {
    products.set(productId, !on);
    changed();
    throw error;
  }
}

export async function toggleFollow(storeSlug: string, on: boolean): Promise<number | null> {
  belongTo(shopperNow().shopper?.id ?? null);
  stores.set(storeSlug, on);
  changed();
  try {
    const result = await accountCall<{ followers: number }>(
      `/api/market/stores/${encodeURIComponent(storeSlug)}/follow`,
      { method: on ? "PUT" : "DELETE" }
    );
    return result.followers;
  } catch (error) {
    stores.set(storeSlug, !on);
    changed();
    throw error;
  }
}
