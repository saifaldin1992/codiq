/**
 * Ledger groups (by entry type) folded into signed totals: `order_completed` adds and every
 * other entry type — the automatic and the manual reversal — subtracts. The wallet, the
 * settlement and the finance reports all read the ledger this way; one copy keeps them from
 * disagreeing.
 */

/** The `_sum` every one of those readers asks for. */
export const LEDGER_SUMS = {
  subtotalIqd: true,
  deliveryFeeIqd: true,
  loyaltyDiscountIqd: true,
  receivedByMerchantIqd: true,
  commissionIqd: true,
  // Marketplace M8b: market coupons the PLATFORM paid. Not a term of the net — the store is paid
  // as if the shopper had paid it: stated so both sides see what the coupons came to.
  platformDiscountIqd: true,
} as const;

interface LedgerGroup {
  entryType: string;
  _count: { _all: number };
  _sum: Record<keyof typeof LEDGER_SUMS, number | null>;
}

export function signedLedgerTotals(groups: LedgerGroup[]) {
  const totals = {
    completedOrders: 0,
    reversedOrders: 0,
    subtotalIqd: 0,
    deliveryFeeIqd: 0,
    loyaltyDiscountIqd: 0,
    receivedByMerchantIqd: 0,
    commissionIqd: 0,
    platformDiscountIqd: 0,
  };
  for (const group of groups) {
    const sign = group.entryType === "order_completed" ? 1 : -1;
    if (sign === 1) totals.completedOrders += group._count._all;
    else totals.reversedOrders += group._count._all;
    for (const key of Object.keys(LEDGER_SUMS) as (keyof typeof LEDGER_SUMS)[])
      totals[key] += sign * (group._sum[key] ?? 0);
  }
  return totals;
}
