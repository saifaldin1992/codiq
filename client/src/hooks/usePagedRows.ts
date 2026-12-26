/** ق-532 — a table read a page at a time from the server, with its search and its next page. */
import { useCallback, useEffect, useState } from "react";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { failureText } from "@/lib/dashboard-api";
import { fetchPage, refetchPages } from "@/lib/paged-list";

const SEARCH_FLOOR = 2;
const WAIT_MS = 250;

/** What is typed, once the typing rests; too short a word is no search. */
export function useSettled(typed: string) {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const text = typed.trim();
    const wait = setTimeout(() => setSettled(text.length < SEARCH_FLOOR ? "" : text), WAIT_MS);
    return () => clearTimeout(wait);
  }, [typed]);
  return settled;
}

export function usePagedRows<Row>(url: string, key: string) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const begin = useLatestRequest();
  const read = useCallback(
    async (ask: () => Promise<{ rows: Row[]; nextCursor: string | null }>, add = false) => {
      const isCurrent = begin();
      setBusy(true);
      try {
        const page = await ask();
        if (!isCurrent()) return;
        setRows((shown) => (add ? [...(shown ?? []), ...page.rows] : page.rows));
        setCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        if (isCurrent()) setFailure(failureText(error));
      } finally {
        if (isCurrent()) setBusy(false);
      }
    },
    [begin]
  );
  useEffect(() => {
    void read(() => fetchPage<Row>(url, key));
  }, [read, url, key]);
  /** The pages on the screen again, after an act. */
  const reload = (shown = rows?.length ?? 0) => read(() => refetchPages<Row>(url, key, shown));
  const more = (after: string) => void read(() => fetchPage<Row>(url, key, after), true);
  return { rows, setRows, cursor, failure, busy, reload, more };
}
