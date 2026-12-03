/** What the owner's finance centre reads from the API. */
export type Totals = {
  completedOrders: number;
  reversedOrders: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  loyaltyDiscountIqd: number;
  commissionIqd: number;
};
export type MerchantRow = {
  merchantId: string;
  email: string;
  businessName: string;
  totals: Totals;
  deliveryToSubtotalBps: number | null;
};
export type Report = {
  period: { from: string; to: string };
  totals: Totals;
  merchants: MerchantRow[];
};
export type Settlement = {
  id: string;
  periodFrom: string;
  periodTo: string;
  ordersCount: number;
  commissionIqd: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  loyaltyDiscountIqd: number | null;
  netPayoutIqd: number | null;
  note: string | null;
  createdAt: string;
};
export type SettlementPreview = {
  periodFrom: string;
  periodTo: string;
  ordersCount: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  loyaltyDiscountIqd: number;
  commissionIqd: number;
  platformDiscountIqd?: number;
  netPayoutIqd: number;
};
