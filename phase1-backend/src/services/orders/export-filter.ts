/**
 * What the orders CSV export filters by — the filters the merchant SEES on the orders list
 * (review batch 7's note, the owner's decision of 2026-11-28): the dates, a status or a list of
 * them («بحاجة لإجراء» is new + processing), the search box, the internal tag and ع-2's filters.
 * The export took only dates and one status, so a search or a tag still exported every order.
 *
 * The search, the tag and ع-2's filters are the list's own (`list-filters.ts`, `orderTagFilter`),
 * so the two answer the same question.
 */
import type { Prisma } from "@prisma/client";
import { fieldLabel } from "../field-labels.js";
import { HttpError } from "../../auth/auth.errors.js";
import { ORDER_STATUSES, orderTagFilter } from "../order-lifecycle.service.js";
import { orderAttributeFilter, orderSearchFilter } from "./list-filters.js";

function exportDate(value: unknown, field: string): Date | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string")
    throw new HttpError(400, "INVALID_DATE_FILTER", `${fieldLabel(field)}: تاريخ غير صالح.`);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf()))
    throw new HttpError(400, "INVALID_DATE_FILTER", `${fieldLabel(field)}: تاريخ غير صالح.`);
  return parsed;
}

function exportStatuses(value: unknown): string[] | undefined {
  if (value === undefined || value === "") return undefined;
  const list = typeof value === "string" ? value.split(",").map((part) => part.trim()) : [];
  if (
    !list.length ||
    list.some((status) => !(ORDER_STATUSES as readonly string[]).includes(status))
  )
    throw new HttpError(422, "INVALID_ORDER_STATUS_FILTER", "حالة الطلب غير معروفة.");
  return list;
}

export async function orderExportFilter(
  storeId: string,
  query: Record<string, unknown>
): Promise<Prisma.StoreOrderWhereInput> {
  const from = exportDate(query.from, "from");
  const to = exportDate(query.to, "to");
  const statuses = exportStatuses(query.status);
  const q = typeof query.q === "string" && query.q.trim() ? query.q.trim() : undefined;
  const tag =
    typeof query.tag === "string" && query.tag.trim() ? orderTagFilter(query.tag) : undefined;
  return {
    ...(statuses ? { status: { in: statuses } } : {}),
    ...(from || to
      ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
    ...(q ? await orderSearchFilter(storeId, q) : {}),
    ...orderAttributeFilter(query),
    ...(tag ? { internalTags: { some: { storeId, tagNormalized: tag } } } : {}),
  };
}
