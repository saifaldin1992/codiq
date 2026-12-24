/**
 * ق-484 — a list of conversations that keeps itself fresh: page one, the pages after it on
 * request, and page one again every fifteen seconds while it is on the screen.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useWhileSeen } from "@/lib/while-seen";
import { jsonCall } from "./http";
import { errorText } from "./useThread";

const POLL_MS = 15_000;
type Line = { id: string; lastMessageAt: string };
type Page<P> = P & { nextCursor: string | null };
/** `rowsOf` and `call` are the screen's own, made once: a new one starts the list again. */
type Source<T, P> = {
  url: string | null;
  rowsOf: (page: P) => T[];
  call?: (url: string, init?: { background?: boolean }) => Promise<unknown>;
  /** A conversation is open in front of the list: it waits. */
  paused?: boolean;
};

/**
 * Page one read again: it says who is at the top now, and who has left it. What was loaded after
 * it stays, unless it has moved up into it.
 */
function refreshed<T extends Line>(held: T[], top: T[], more: boolean): T[] {
  const last = top.at(-1);
  if (!more || !last) return top;
  const above = new Set(top.map((line) => line.id));
  return [
    ...top,
    ...held.filter((line) => !above.has(line.id) && line.lastMessageAt <= last.lastMessageAt),
  ];
}

export function useInbox<T extends Line, P extends object>(source: Source<T, P>) {
  const { url, rowsOf, call = jsonCall } = source;
  const [rows, setRows] = useState<T[] | null>(null);
  const [page, setPage] = useState<P | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [moreFailure, setMoreFailure] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const deep = useRef(false); // pages past the first are on the screen, with their own cursor
  const shown = useRef(url); // the list on the screen: another's late answer is dropped
  const read = useCallback(
    async (background: boolean) => {
      if (!url) return;
      const now = (await call(url, { background })) as Page<P>;
      if (shown.current !== url) return;
      const top = rowsOf(now);
      const more = now.nextCursor !== null && deep.current;
      setRows((held) => refreshed(held ?? [], top, more));
      deep.current = more;
      if (!more) setNextCursor(now.nextCursor);
      setPage(now);
      setFailure(null);
    },
    [url, rowsOf, call]
  );
  const load = useCallback(
    () => read(false).catch((error) => shown.current === url && setFailure(errorText(error))),
    [read, url]
  );
  useEffect(() => {
    shown.current = url;
    deep.current = false;
    setRows(null);
    setFailure(null);
    setNextCursor(null);
    void load();
  }, [load, url]);
  useWhileSeen(POLL_MS, () => (source.paused ? Promise.resolve() : read(true)));
  const loadMore = async () => {
    if (!url || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const at = `${url.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(nextCursor)}`;
      const next = (await call(`${url}${at}`)) as Page<P>;
      if (shown.current !== url) return;
      deep.current = true;
      setRows((held) => refreshed(rowsOf(next), held ?? [], true));
      setNextCursor(next.nextCursor);
      setMoreFailure(null);
    } catch (error) {
      setMoreFailure(errorText(error));
    } finally {
      setLoadingMore(false);
    }
  };
  return { rows, page, nextCursor, failure, moreFailure, loadingMore, load, loadMore };
}
