/** What the analytics endpoints answer (analytics.service.ts). */
export type Summary = {
  period: { from: string; to: string };
  revenue: {
    revenueIqd: number;
    subtotalIqd: number;
    deliveryFeeIqd: number;
    commissionIqd: number;
    completedOrders: number;
    reversedOrders: number;
  };
  ordersCount: number;
  averageOrderValueIqd: number;
  newCustomers: number;
  // ق-135: apart from `revenue` by design — that block is money the platform carried, this one is
  // cash already in the drawer. Optional, so an older server renders without it.
  pos?: {
    completedSales: number;
    returnedSales: number;
    takingsIqd: number;
    countsTowardPlanQuota: boolean;
  };
};
export type SeriesBucket = { bucketStart: string; ordersCount: number; totalIqd: number };
export type TopProduct = {
  productId: string | null;
  variantId: string | null;
  productName: string;
  variantName: string | null;
  sku: string | null;
  units: number;
  revenueIqd: number;
};
export type FunnelRow = { status: string; count: number };

export type Interval = "day" | "week" | "month";
export type TopSort = "revenue" | "units";
