/**
 * A paged list on a dashboard screen (`{ <key>: T[], nextCursor }`): page one on load, the next
 * page on «تحميل المزيد», page one again on `reload` after an action changed the list.
 */
import { useCallback, useEffect, useState } from "react";
import { fetchPage } from "@/lib/paged-list";

export function usePaged<T>(url: string | null, key: string) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(
    async (cursor?: string | null) => {
      if (!url) return;
      setBusy(true);
      try {
        const page = await fetchPage<T>(url, key, cursor);
        setRows((current) => (cursor ? [...(current ?? []), ...page.rows] : page.rows));
        setNextCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure((error as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [url, key]
  );
  useEffect(() => {
    void load();
  }, [load]);
  return {
    rows,
    nextCursor,
    busy,
    failure,
    reload: () => load(),
    more: () => load(nextCursor),
  };
}
