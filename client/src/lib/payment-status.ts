/** An order's payment status in Arabic — one list for the board, the order page and the home. */
import { t } from "@/i18n";

const STATUSES = [
  "unpaid",
  "awaiting_transfer",
  "awaiting_payment",
  "instalments",
  "paid",
  "partially_paid",
  "refunded",
] as const;

export function paymentStatusLabel(status: string) {
  const known = STATUSES.find((entry) => entry === status);
  return known ? t(`orders.board.paymentStatus.${known}`) : status;
}
