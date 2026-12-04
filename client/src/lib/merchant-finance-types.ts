/** The shapes the merchant finance screen reads from `/api/merchant/finance/*`. */
export type Totals = {
  completedOrders: number;
  reversedOrders: number;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  commissionIqd: number;
};
export type Entry = {
  id: string;
  entryType: string;
  subtotalIqd: number;
  deliveryFeeIqd: number;
  commissionIqd: number;
  commissionBps: number;
  createdAt: string;
  store: { slug: string; name: string };
  order: { orderNumber: string };
};
export type Settlement = {
  id: string;
  periodFrom: string;
  periodTo: string;
  ordersCount: number;
  commissionIqd: number;
  netPayoutIqd: number | null;
  note: string | null;
  createdAt: string;
};
