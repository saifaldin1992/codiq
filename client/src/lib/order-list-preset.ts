/** ق-386 — what an old orders link (`/orders/new`, `/orders/returned`…) opens in the workspace. */
export type OrderListPreset = {
  title: string;
  status?:
    | "new"
    | "processing"
    | "preparation"
    | "out_for_delivery"
    | "completed"
    | "cancelled"
    | "rejected"
    | "returned";
  preset?: "action-needed" | "unconfirmed";
};
