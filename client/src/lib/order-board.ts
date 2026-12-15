/**
 * Ideas study ع-2 — the orders list's finer filters as query parameters. The list, the CSV link
 * and the status-tab counts build their queries from here, so the three never disagree; the
 * server reads the same names (services/orders/list-filters.ts).
 */
import { dayEndIso, dayStartIso } from "@/lib/baghdad-time";

export type BoardFilters = {
  governorate: string;
  paymentMethod: string;
  paymentStatus: string;
  channel: string;
  courier: string;
  productId: string;
  variantId: string;
  stage: string; // ع-1: the delivery stage
};
export const EMPTY_BOARD: BoardFilters = {
  governorate: "",
  paymentMethod: "",
  paymentStatus: "",
  channel: "",
  courier: "",
  productId: "",
  variantId: "",
  stage: "",
};

/** Adds every chosen finer filter to a list, export or counts query. */
export function boardParams(params: URLSearchParams, board: BoardFilters | undefined) {
  for (const [name, value] of Object.entries(board ?? {})) if (value) params.set(name, value);
  return params;
}

/** ل-11: does anything beyond the screen's own status narrow the list? */
export function isNarrowed(
  applied: { q: string; from: string; to: string; storeSlug: string; merchantId: string } & {
    status: string;
    tag: string;
    board: BoardFilters;
  },
  modeStatus: string
) {
  const { q, from, to, storeSlug, merchantId, tag } = applied;
  return (
    [q, from, to, storeSlug, merchantId, tag].some(Boolean) ||
    applied.status !== modeStatus ||
    Object.values(applied.board).some(Boolean)
  );
}

/** The counts' query: every filter on screen except the status (the tabs choose that). */
export function countsQuery(applied: {
  q: string;
  from: string;
  to: string;
  tag: string;
  board: BoardFilters;
}) {
  const params = new URLSearchParams();
  if (applied.q.trim()) params.set("q", applied.q.trim());
  if (applied.from) params.set("from", dayStartIso(applied.from));
  if (applied.to) params.set("to", dayEndIso(applied.to));
  if (applied.tag) params.set("tag", applied.tag);
  return boardParams(params, applied.board).toString();
}
