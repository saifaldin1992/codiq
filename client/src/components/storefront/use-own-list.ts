/**
 * ق-386 — a list of the signed-in shopper's own (his wishlist, his returns): page one, the pages
 * after it, and an action on one row that reads the list again once it is done.
 */
import { useCallback, useEffect, useState } from "react";

type Page<T> = { rows: T[]; nextCursor: string | null };
const wordsOf = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/** `read` must keep its identity between renders (useCallback): a new one reads again. */
export function useOwnList<T>(
  read: (cursor?: string) => Promise<Page<T>>,
  signedIn: boolean,
  failed: string
) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      try {
        const page = await read(cursor);
        setRows((current) => (cursor ? [...(current ?? []), ...page.rows] : page.rows));
        setNextCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure(wordsOf(error, failed));
      } finally {
        setLoadingMore(false);
      }
    },
    [read, failed]
  );
  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn, load]);

  async function act(id: string, action: () => Promise<unknown>, refused: string) {
    setBusyId(id);
    try {
      await action();
      await load();
    } catch (error) {
      setFailure(wordsOf(error, refused));
    } finally {
      setBusyId(null);
    }
  }
  return { rows, nextCursor, loadingMore, failure, busyId, load, act };
}
