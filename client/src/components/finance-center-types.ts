/** What the owner's finance centre reads from the API. */
export type Totals = {
  completedOrders: number;
  reversedOrders: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  loyaltyDiscountIqd: number;
  /** ق-408: what reached the merchant directly — the platform never held it. */
  receivedByMerchantIqd?: number;
  commissionIqd: number;
};
export type MerchantRow = {
  merchantId: string;
  email: string;
  businessName: string;
  totals: Totals;
  deliveryToSubtotalBps: number | null;
  /** ق-409: the settled account. Above zero Codiq owes the merchant; below zero he owes. */
  openingBalanceIqd: number;
};
export type Report = {
  period: { from: string; to: string };
  totals: Totals;
  merchants: MerchantRow[];
};
export type SettlementPreview = {
  periodFrom: string;
  periodTo: string;
  ordersCount: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  loyaltyDiscountIqd: number;
  receivedByMerchantIqd?: number;
  commissionIqd: number;
  platformDiscountIqd?: number;
  netPayoutIqd: number;
  openingBalanceIqd: number;
  closingBalanceIqd: number;
};
