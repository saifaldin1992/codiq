/**
 * A paged market list under one key (`products`, `stores`…): first page when the URL changes, more
 * on demand.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { marketGet } from "./market-api";

export function useMarketList<T>(url: string | null, key: string) {
  const [items, setItems] = useState<T[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailure, setMoreFailure] = useState<string | null>(null);
  const generation = useRef(0);
  // Set before the first await: a second tap (or scroll trigger) before React re-renders saw the
  // old `loadingMore` and fetched the same cursor twice, so a page showed up twice.
  const busy = useRef(false);

  useEffect(() => {
    if (!url) {
      setItems(null);
      setNextCursor(null);
      return;
    }
    const mine = ++generation.current;
    const controller = new AbortController();
    setItems(null);
    setFailure(null);
    setMoreFailure(null);
    setNextCursor(null);
    marketGet<Record<string, unknown>>(url, { signal: controller.signal })
      .then((page) => {
        if (mine === generation.current) {
          setItems((page[key] as T[]) ?? []);
          setNextCursor((page.nextCursor as string | null) ?? null);
        }
      })
      .catch((error: Error) => {
        if (mine === generation.current && error.name !== "AbortError") setFailure(error.message);
      });
    return () => controller.abort();
  }, [url, key]);

  const loadMore = useCallback(async () => {
    if (!url || !nextCursor || busy.current) return;
    const mine = generation.current;
    busy.current = true;
    setLoadingMore(true);
    try {
      const page = await marketGet<Record<string, unknown>>(withCursor(url, nextCursor));
      if (mine !== generation.current) return;
      setItems((current) => appendNew(current ?? [], (page[key] as T[]) ?? []));
      setNextCursor((page.nextCursor as string | null) ?? null);
      setMoreFailure(null);
    } catch (error) {
      // The list stays and the button retries; MoreButton shows why (owner's call, review 3).
      if (mine === generation.current) setMoreFailure((error as Error).message);
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [url, key, nextCursor]);

  return { items, nextCursor, failure, moreFailure, loadMore, loadingMore };
}

const withCursor = (url: string, cursor: string) =>
  `${url}${url.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}`;

/** A page that overlaps the one before (a row moved between requests) does not repeat it. */
export function appendNew<T>(current: T[], page: T[]): T[] {
  const idOf = (item: T) => (item as { id?: unknown })?.id;
  const seen = new Set<unknown>(current.map(idOf).filter((id) => id !== undefined));
  return [...current, ...page.filter((item) => idOf(item) === undefined || !seen.has(idOf(item)))];
}

export function queryString(params: Record<string, string | number | boolean | undefined | null>) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) continue;
    search.set(name, value === true ? "1" : String(value));
  }
  return search.toString();
}
