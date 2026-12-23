/**
 * What the orders list, its CSV export and the counts narrow by status: a status, or a list of them
 * («بحاجة لإجراء» is a list). Beside the statuses stands one more word, `codes-owed` (ق-432): an
 * order that is paid for and still owed codes waits on the merchant whatever its status is.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { ORDER_STATUSES } from "../../../../shared/orders/transitions.js";

export const CODES_OWED = "codes-owed";
const TO_ACT_ON = ["new", "processing"];

/** Owed codes and not found by its status already; a closed order is owed nothing. */
export const owedCodes: Prisma.StoreOrderWhereInput = {
  codesOwed: true,
  status: { notIn: [...TO_ACT_ON, "cancelled", "rejected", "returned"] },
};

/** «بحاجة لإجراء»: the menu's number counts what the list shows. */
export const needsAction: Prisma.StoreOrderWhereInput = {
  OR: [{ status: { in: TO_ACT_ON } }, owedCodes],
};

export function orderStatusFilter(value: unknown): Prisma.StoreOrderWhereInput {
  if (value === undefined || value === "") return {};
  const asked = typeof value === "string" ? value.split(",").map((part) => part.trim()) : [];
  const statuses = asked.filter((part) => part !== CODES_OWED);
  const known = statuses.every((part) => (ORDER_STATUSES as readonly string[]).includes(part));
  if (!asked.length || !known)
    throw new HttpError(422, "INVALID_ORDER_STATUS_FILTER", "حالة الطلب غير معروفة.");
  const byStatus = { status: { in: statuses } };
  if (statuses.length === asked.length) return byStatus;
  return statuses.length ? { OR: [byStatus, owedCodes] } : owedCodes;
}
