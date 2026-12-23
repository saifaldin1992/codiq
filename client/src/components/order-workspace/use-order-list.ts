/**
 * The orders list's data: the filters on it, its pages, and (ق-472) what arrives while it is
 * open. A new order joins the top by itself while the merchant is there; further down the list
 * nothing moves under the finger — the notice says it, and a press brings it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { countsQuery, unfiltered, type AppliedOrderFilters } from "@/lib/order-board";
import { ordersPageHref } from "@/lib/order-export";
import { arrivals, withNewest } from "@/lib/order-live";
import { ACTION_NEEDED_STATUSES, api, basePath, errorMessage, sortOrdersDesc } from "./shared";
import type { Order, Scope, StatusFilter } from "./shared";
import { useStatusCounts } from "./status-counts";

type Page = { orders: Order[]; nextCursor: string | null; availableTags?: string[] };
type Read = (cursor: string | null, background?: boolean) => Promise<Page>;

/** Above this the merchant is at the top of the list, and it may grow there. */
const NEAR_TOP_PX = 240;
const SHOWS_NEW = ["", "action-needed", "unconfirmed", "new"];

function usePages(read: Read) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  // Every tag the STORE uses, from the server — not only the tags on the loaded page.
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [busy, setBusy] = useState<"first" | "more" | null>("first");
  const [failure, setFailure] = useState<string | null>(null);
  const latest = useLatestOnly(); // a slow answer for the previous filter never paints this one
  const load = useCallback(
    async (after: string | null = null) => {
      setBusy(after ? "more" : "first");
      try {
        const page = await latest(read(after));
        if (page.availableTags) setAvailableTags(page.availableTags);
        setOrders((shown) => sortOrdersDesc(after ? [...shown, ...page.orders] : page.orders));
        setCursor(page.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure(errorMessage(error));
        if (!after) setOrders([]);
      } finally {
        setBusy(null);
      }
    },
    [latest, read]
  );
  return { orders, setOrders, cursor, setCursor, availableTags, busy, failure, setFailure, load };
}

/** `marked`: the rows that came while the list is open. `unseen`: what the notice still counts. */
function useArrivals(read: Read, pages: ReturnType<typeof usePages>) {
  const { orders, setOrders, setCursor } = pages;
  const [marked, setMarked] = useState<string[]>([]);
  const [unseen, setUnseen] = useState(0);
  const now = useRef({ read, orders, marked });
  useEffect(() => {
    now.current = { read, orders, marked };
  });
  useEffect(() => {
    setMarked([]);
    setUnseen(0);
  }, [read]);

  /** Reads the newest page and takes it in; `pressed`: from the notice, wherever he stands. */
  const look = useCallback(
    async (pressed = false) => {
      const page = await read(null, true).catch(() => null);
      if (!page || now.current.read !== read) return; // offline, or the filters changed since
      const came = arrivals(now.current.orders, page);
      const fresh = came.filter((id) => !now.current.marked.includes(id));
      if (fresh.length) {
        setMarked((ids) => [...ids, ...fresh]);
        if (!pressed) setUnseen((count) => count + fresh.length);
      }
      if (came.length && !pressed && window.scrollY > NEAR_TOP_PX) return;
      const next = withNewest(now.current.orders, page);
      setOrders(next.orders);
      if (next.fromPage) setCursor(page.nextCursor);
    },
    [read, setOrders, setCursor]
  );
  return { marked, unseen, setUnseen, look };
}

export function useOrderList(scope: Scope, status: StatusFilter, pageSize: number) {
  const [applied, setApplied] = useState<AppliedOrderFilters>(() => unfiltered(status));
  const path = basePath(scope); // the same two paths, written once in shared
  const read = useCallback<Read>(
    (cursor, background) => {
      const paging = { limit: pageSize, cursor };
      return api(ordersPageHref(path, applied, ACTION_NEEDED_STATUSES, paging), { background });
    },
    [applied, path, pageSize]
  );
  const pages = usePages(read);
  const { load, orders } = pages;
  const { marked, unseen, setUnseen, look } = useArrivals(read, pages);
  useEffect(() => {
    setApplied((current) => (current.status === status ? current : { ...current, status }));
  }, [status]);
  useEffect(() => {
    void load();
  }, [load]);

  // ع-2: each chip's count under the other filters on screen (modules/order-board).
  const slug = scope.kind === "merchant" ? scope.storeSlug : null;
  const showsNew = SHOWS_NEW.includes(applied.status);
  const board = useStatusCounts(slug, countsQuery(applied), orders, (before, now) => {
    void look();
    const grew = (now.new ?? 0) - (before.new ?? 0);
    if (!showsNew && grew > 0) setUnseen((count) => count + grew);
  });
  /** The notice's press: the new ones, from the top. */
  function seeArrived() {
    setUnseen(0);
    if (!showsNew) setApplied((current) => ({ ...current, status: "new" }));
    else void look(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const arrived = { marked, unseen, see: seeArrived };
  return { ...pages, applied, setApplied, board, arrived };
}
