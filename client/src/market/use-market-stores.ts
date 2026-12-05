/** One paged directory query: first page on mount or when the query changes, more on demand. */
import { useMarketList } from "./use-market-list";
import type { MarketStoreCard } from "./market-types";

export function marketStoresUrl(
  params: Record<string, string | number | boolean | undefined | null>
) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    search.set(key, value === true ? "1" : String(value));
  }
  return `/api/market/stores?${search.toString()}`;
}

/**
 * The stores directory's paged list. It was its own copy of `useMarketList` and had drifted: no
 * guard against a second tap (the same page twice) and a failed «عرض المزيد» reported as the
 * whole directory failing. It is that hook now, under the `stores` key.
 */
export function useMarketStores(url: string | null) {
  const list = useMarketList<MarketStoreCard>(url, "stores");
  return { ...list, stores: list.items };
}
