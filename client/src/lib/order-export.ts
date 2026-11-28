/**
 * The orders CSV link — the filters on screen, all of them (owner's decision, 2026-11-28): the
 * days (Baghdad's), the status or «بحاجة لإجراء» (new + processing), the search and the tag.
 * The link carried only the dates and one status, so a search or a tag still exported every
 * order. The server reads the same fields (services/orders/export-filter.ts).
 */
import { dayEndIso, dayStartIso } from "@/lib/baghdad-time";

export type OrderExportFilters = {
  from: string;
  to: string;
  status: string;
  q: string;
  tag: string;
};

export function ordersExportHref(
  base: string,
  filters: OrderExportFilters,
  actionNeeded: string[]
) {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", dayStartIso(filters.from));
  if (filters.to) params.set("to", dayEndIso(filters.to));
  const status = filters.status === "action-needed" ? actionNeeded.join(",") : filters.status;
  if (status) params.set("status", status);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.tag) params.set("tag", filters.tag);
  return `${base}/export.csv?${params.toString()}`;
}
