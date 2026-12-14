/**
 * Ideas study ج-1 (3) — money a merchant was paid directly for a manual order. The platform
 * never held it, so it leaves the payout like the redeemed points do; the finance centre states
 * it beside the other parts so they still add up to the net.
 */
import { t } from "@/i18n";
import { numberFormat as money } from "@/lib/locale";
import type { Totals } from "./finance-center-types";

/**
 * Audit 17-ب: what the platform owes — the merchant wallet's `netPayout` formula. The cards
 * alone invited «sales + delivery − commission», overstating it by points and direct payments.
 */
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

/** The merchant wallet's «paid to you directly» row; none when nothing was (19-د's rule). */
export function receivedYouRow(amount = 0) {
  if (!amount) return [];
  const value = t("finance.amount", { amount: money.format(amount) });
  return [{ label: t("finance.receivedYou"), value: `− ${value}` }];
}
