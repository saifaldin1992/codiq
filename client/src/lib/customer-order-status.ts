/**
 * What a shopper reads for an order's state and time — one copy for «طلباتي», the order page
 * and the public tracking page, which each kept their own until the customer invoice (B-21)
 * needed room on the order page. An unknown status is shown as it came, never hidden.
 */
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dateTimeFormat } from "@/lib/locale";

const LABELS: Record<string, MessageKey> = {
  new: "orderStatus.new",
  processing: "orderStatus.processing",
  preparation: "orderStatus.preparation",
  out_for_delivery: "orderStatus.out_for_delivery",
  completed: "orderStatus.completed",
  cancelled: "orderStatus.cancelled",
  rejected: "orderStatus.rejected",
  returned: "orderStatus.returned",
};

export function orderStatusLabel(status: string) {
  const key = LABELS[status];
  return key ? t(key) : status;
}

export function orderDateTime(value: string) {
  return dateTimeFormat.format(new Date(value));
}
