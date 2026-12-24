/**
 * A paged list on a dashboard screen (`{ <key>: T[], nextCursor }`): page one on load, the next
 * page on «تحميل المزيد», and on `reload` — after an action changed the list — the pages already
 * shown, so the reader stays where he was. Of another address nothing stays on the screen, and a
 * late answer to the first one is dropped.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { failureText } from "@/lib/dashboard-api";
import { fetchPage, refetchPages } from "@/lib/paged-list";

export function usePaged<T>(url: string | null, key: string) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const begin = useLatestRequest();
  const shown = useRef(0);
  shown.current = rows?.length ?? 0;
  const load = useCallback(
    async (cursor?: string | null) => {
      if (!url) return;
      // Whoever awaits this is always answered, also when a newer reading took its place.
      const isCurrent = begin();
      setBusy(true);
      try {
        const page = cursor
          ? await fetchPage<T>(url, key, cursor)
          : await refetchPages<T>(url, key, shown.current);
        if (!isCurrent()) return;
        setRows((current) => (cursor ? [...(current ?? []), ...page.rows] : page.rows));
        setNextCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        if (isCurrent()) setFailure(failureText(error));
      } finally {
        if (isCurrent()) setBusy(false);
      }
    },
    [url, key, begin]
  );
  useEffect(() => {
    shown.current = 0;
    setRows(null);
    setNextCursor(null);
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
