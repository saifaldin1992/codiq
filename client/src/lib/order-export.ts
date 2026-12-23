/**
 * The orders CSV link — the filters on screen, all of them (owner's decision, 2026-11-28): the
 * days (Baghdad's), the status or «بحاجة لإجراء» (new + processing), the search, the tag and ع-2's.
 * The link carried only the dates and one status, so a search or a tag still exported every
 * order. The server reads the same fields (services/orders/export-filter.ts).
 */
import { dayEndIso, dayStartIso } from "@/lib/baghdad-time";
import { type AppliedOrderFilters, boardParams, type BoardFilters } from "@/lib/order-board";

type OrderExportFilters = {
  from: string;
  to: string;
  status: string;
  q: string;
  tag: string;
  board?: BoardFilters; // ع-2: the finer filters
};

function orderParams(filters: OrderExportFilters, actionNeeded: readonly string[]) {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", dayStartIso(filters.from));
  if (filters.to) params.set("to", dayEndIso(filters.to));
  const status = filters.status === "action-needed" ? actionNeeded.join(",") : filters.status;
  if (status) params.set("status", status);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.tag) params.set("tag", filters.tag);
  return boardParams(params, filters.board);
}

export function ordersExportHref(
  base: string,
  filters: OrderExportFilters,
  actionNeeded: readonly string[]
) {
  return `${base}/export.csv?${orderParams(filters, actionNeeded).toString()}`;
}

type Paging = { limit: number; cursor: string | null };

/** ق-472: one page of the list — «بحاجة لإجراء» too is one list, in one order, with one cursor. */
export function ordersPageHref(
  base: string,
  filters: AppliedOrderFilters,
  actionNeeded: readonly string[],
  { limit, cursor }: Paging
) {
  const params = orderParams(filters, actionNeeded);
  if (filters.storeSlug.trim()) params.set("storeSlug", filters.storeSlug.trim());
  if (filters.merchantId.trim()) params.set("merchantId", filters.merchantId.trim());
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  return `${base}?${params.toString()}`;
}
