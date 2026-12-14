/**
 * Ledger groups (by entry type) folded into signed totals: `order_completed` adds and every
 * other entry type — the automatic and the manual reversal — subtracts. The wallet and the
 * finance reports both read the ledger this way; one copy keeps them from disagreeing.
 */
interface LedgerGroup {
  entryType: string;
  _count: { _all: number };
  _sum: {
    subtotalIqd: number | null;
    deliveryFeeIqd: number | null;
    loyaltyDiscountIqd: number | null;
    receivedByMerchantIqd: number | null;
    commissionIqd: number | null;
  };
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
  };
  for (const group of groups) {
    const sign = group.entryType === "order_completed" ? 1 : -1;
    if (sign === 1) totals.completedOrders += group._count._all;
    else totals.reversedOrders += group._count._all;
    totals.subtotalIqd += sign * (group._sum.subtotalIqd ?? 0);
    totals.deliveryFeeIqd += sign * (group._sum.deliveryFeeIqd ?? 0);
    totals.loyaltyDiscountIqd += sign * (group._sum.loyaltyDiscountIqd ?? 0);
    totals.receivedByMerchantIqd += sign * (group._sum.receivedByMerchantIqd ?? 0);
    totals.commissionIqd += sign * (group._sum.commissionIqd ?? 0);
  }
  return totals;
}
