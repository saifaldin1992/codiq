/**
 * What the orders list, its CSV export and the counts narrow by status: a status, or a list of them
 * («بحاجة لإجراء» is a list). Beside the statuses stand two more words: `codes-owed` (ق-432), an
 * order that is paid for and still owed codes, which waits on the merchant whatever its status is;
 * and `unconfirmed` (ق-473), an order whose customer has not said yes yet.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { ASKED_SOURCE, ASKED_STATUSES } from "../../../../shared/orders/contact-marks.js";
import { ORDER_STATUSES } from "../../../../shared/orders/transitions.js";

export const CODES_OWED = "codes-owed";
export const UNCONFIRMED = "unconfirmed";
const TO_ACT_ON = ["new", "processing"];

/** Owed codes and not found by its status already; a closed order is owed nothing. */
export const owedCodes: Prisma.StoreOrderWhereInput = {
  codesOwed: true,
  status: { notIn: [...TO_ACT_ON, "cancelled", "rejected", "returned"] },
};

/** ق-473: nobody asked yet, or the customer did not answer or put it off. */
export const unconfirmed: Prisma.StoreOrderWhereInput = {
  source: ASKED_SOURCE,
  status: { in: [...ASKED_STATUSES] },
  contactMarks: { none: { isCurrent: true, mark: "confirmed" } },
};

const WORDS = new Map([
  [CODES_OWED, owedCodes],
  [UNCONFIRMED, unconfirmed],
]);

/** «بحاجة لإجراء»: the menu's number counts what the list shows. */
export const needsAction: Prisma.StoreOrderWhereInput = {
  OR: [{ status: { in: TO_ACT_ON } }, owedCodes],
};

export function orderStatusFilter(value: unknown): Prisma.StoreOrderWhereInput {
  if (value === undefined || value === "") return {};
  const asked = typeof value === "string" ? value.split(",").map((part) => part.trim()) : [];
  const words = asked.flatMap((part) => WORDS.get(part) ?? []);
  const statuses = asked.filter((part) => !WORDS.has(part));
  const known = statuses.every((part) => (ORDER_STATUSES as readonly string[]).includes(part));
  if (!asked.length || !known)
    throw new HttpError(422, "INVALID_ORDER_STATUS_FILTER", "حالة الطلب غير معروفة.");
  const byStatus = { status: { in: statuses } };
  if (!words.length) return byStatus;
  // Under one key of its own: the channel filter beside it speaks of `source` too.
  return { OR: statuses.length ? [byStatus, ...words] : words };
}
