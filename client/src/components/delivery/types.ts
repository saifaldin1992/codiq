/** What «نقد التوصيل» reads from the API: what each courier holds, and the days' movement. */
import type { CourierRow } from "@/components/delivery-courier";

/** `courierName` is null for the orders nobody wrote a courier on (ق-413). */
export type CourierHolding = { courierName: string | null; heldIqd: number; since: string };

export type OutstandingRow = {
  id: string;
  orderNumber: string;
  courierName: string | null;
  trackingNumber: string | null;
  handedOverAt: string;
  codIqd: number;
  /** Delivered, then returned: its cash may have gone back to the shopper. */
  returned: boolean;
};

export type DeliveryReport = {
  window: { from: string; to: string; courier: string | null };
  couriers: CourierRow[];
  totals: { handedOver: number; delivered: number; collectedIqd: number };
  outstandingTotal: number;
  outstanding: OutstandingRow[];
  heldNow: CourierHolding[];
  heldNowIqd: number;
};

export type CashOutcome = "received" | "refunded";
