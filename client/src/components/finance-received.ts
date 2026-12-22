/**
 * ق-408, ج-1 (3) — the money that reached the merchants directly: the cash at the door, and what
 * they took beforehand. Codiq never held it, so it leaves the net like the redeemed points do; the
 * finance centre states it beside the other parts so they still add up.
 */
import { t } from "@/i18n";
import { numberFormat as money } from "@/lib/locale";
import type { Totals } from "./finance-center-types";

/** What the orders leave between Codiq and the merchants — the server's `netPayout` formula. */
export const netDue = (totals: Totals) =>
  totals.subtotalIqd +
  totals.deliveryFeeIqd -
  totals.loyaltyDiscountIqd -
  totals.commissionIqd -
  (totals.receivedByMerchantIqd ?? 0);

/** The finance centre's card for the period's direct payments. */
export function receivedCard(amount = 0) {
  return {
    label: t("finance.received"),
    value: t("finance.amount", { amount: money.format(amount) }),
  };
}

/** The settlement sentence's «− paid directly» term; nothing when there is none. */
export function receivedPart(amount = 0) {
  return amount ? t("finance.receivedPart", { amount: money.format(amount) }) : "";
}
