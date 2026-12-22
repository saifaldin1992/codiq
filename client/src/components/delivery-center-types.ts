/** What «نقد التوصيل» reads from the API: the window per courier, and what each holds now. */
import type { CourierHolding } from "@/components/CourierHoldings";
import type { CourierRow } from "@/components/delivery-courier";

type OutstandingRow = {
  id: string;
  orderNumber: string;
  courierName: string;
  trackingNumber: string | null;
  handedOverAt: string;
  codIqd: number;
};
export type DeliveryReport = {
  window: { from: string; to: string; courier: string | null };
  couriers: CourierRow[];
  totals: {
    handedOver: number;
    delivered: number;
    collectedIqd: number;
    receivedIqd: number;
    outstandingIqd: number;
  };
  outstandingTotal: number;
  outstanding: OutstandingRow[];
  heldNow: CourierHolding[];
};
