/** The store's products with what the market shows of each, a page at a time, or those named. */
import { useCallback, useEffect, useState } from "react";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import type { Row } from "./types";

const TYPING_MS = 250;
type Page = { products: Row[]; nextCursor: string | null };

export function useCatalogRows(base: string | null) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState("");
  const [name, setName] = useState("");
  const begin = useLatestRequest();
  useEffect(() => {
    const timer = window.setTimeout(() => setName(typed.trim()), TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const load = useCallback(
    async (after?: string | null) => {
      if (!base) return;
      const isCurrent = begin();
      setAdding(Boolean(after));
      const asked = new URLSearchParams({ limit: "25" });
      if (name) asked.set("q", name);
      if (after) asked.set("cursor", after);
      try {
        const page = await dashboardApi<Page>(`${base}/products?${asked}`);
        if (!isCurrent()) return;
        setRows((current) => (after ? [...(current ?? []), ...page.products] : page.products));
        setCursor(page.nextCursor);
        setUnread(null);
      } catch (error) {
        if (isCurrent()) setUnread(failureText(error));
      } finally {
        if (isCurrent()) setAdding(false);
      }
    },
    [base, name, begin]
  );
  useEffect(() => {
    void load();
  }, [load]);
  const replace = (next: Row) =>
    setRows((current) => current?.map((row) => (row.id === next.id ? next : row)) ?? null);
  return { rows, replace, cursor, unread, adding, load, typed, setTyped, name };
}
