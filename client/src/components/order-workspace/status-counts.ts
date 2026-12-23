/**
 * The numbers on the orders list's status tabs, under the filters on screen (the status aside),
 * and the couriers and delivery stages the finer filters offer. ق-472: they are read again every
 * twenty seconds while the page is seen, so a new order shows without a reload.
 */
import { useEffect, useRef, useState } from "react";
import { dashboardApi } from "@/lib/dashboard-api";

export type Stage = { code: string; label: string; enabled: boolean };
export type Board = {
  counts: Record<string, number>;
  total: number;
  couriers: string[];
  deliveryStages: Stage[];
};
type Counts = Board["counts"];
/** An order came or moved: the numbers before and after. */
type OnMoved = (before: Counts, now: Counts) => void;

const EVERY_MS = 20_000;
const moved = (before: Counts, now: Counts) => JSON.stringify(before) !== JSON.stringify(now);

/**
 * `query` is the list's own query without status, limit or cursor; a `null` store (the platform
 * view) asks nothing. `refresh` changes with the rows on screen, and asks again.
 */
export function useStatusCounts(
  storeSlug: string | null,
  query: string,
  refresh: unknown,
  onMoved: OnMoved
) {
  const [board, setBoard] = useState<Board | null>(null);
  const held = useRef<{ url: string; counts: Counts } | null>(null);
  const tell = useRef(onMoved);
  useEffect(() => {
    tell.current = onMoved;
  });
  useEffect(() => {
    if (!storeSlug) return;
    let live = true;
    const store = encodeURIComponent(storeSlug);
    const url = `/api/merchant/stores/${store}/order-status-counts?${query}`;
    const take = (now: Board) => {
      if (!live) return;
      const before = held.current?.url === url ? held.current.counts : now.counts;
      held.current = { url, counts: now.counts };
      setBoard(now);
      if (moved(before, now.counts)) tell.current(before, now.counts);
    };
    dashboardApi<Board>(url)
      .then(take)
      .catch(() => live && setBoard(null));
    const again = () => {
      if (document.hidden) return;
      dashboardApi<Board>(url, { background: true })
        .then(take)
        .catch(() => undefined); // the next look asks again
    };
    const timer = window.setInterval(again, EVERY_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [storeSlug, query, refresh]);
  return board;
}

/** The number a status chip shows: «بحاجة لإجراء» is new + processing, «الكل» the total. */
export function chipCount(board: Board | null, value: string, actionNeeded: readonly string[]) {
  if (!board) return null;
  if (value === "") return board.total;
  const parts = value === "action-needed" ? actionNeeded : [value];
  return parts.reduce((sum, status) => sum + (board.counts[status] ?? 0), 0);
}
