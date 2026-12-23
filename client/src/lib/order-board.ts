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
  contact: string; // ق-473: what the customer said when asked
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
  contact: "",
};

/** Adds every chosen finer filter to a list, export or counts query. */
export function boardParams(params: URLSearchParams, board: BoardFilters | undefined) {
  for (const [name, value] of Object.entries(board ?? {})) if (value) params.set(name, value);
  return params;
}

export type AppliedOrderFilters = { q: string; from: string; to: string; storeSlug: string } & {
  merchantId: string;
  status: string;
  tag: string;
  board: BoardFilters;
};

/** Nothing narrows the list but the screen it was opened from. */
export const unfiltered = (status: string): AppliedOrderFilters => ({
  q: "",
  from: "",
  to: "",
  storeSlug: "",
  merchantId: "",
  status,
  tag: "",
  board: EMPTY_BOARD,
});

/**
 * ل-10 / ل-11: how many filters narrow the list (none = nothing to clear). A date range is one;
 * a variant rides its product.
 */
export function appliedFilterCount(applied: AppliedOrderFilters, modeStatus: string) {
  const { q, from, to, storeSlug, merchantId, tag, board } = applied;
  return (
    [q, from || to, storeSlug, merchantId, tag].filter(Boolean).length +
    (applied.status !== modeStatus ? 1 : 0) +
    Object.entries(board).filter(([name, value]) => value && name !== "variantId").length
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
