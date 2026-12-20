/**
 * ق-364 — the order state machine, written once for the server that enforces it
 * (phase1-backend/src/services/order-lifecycle.service.ts) and the order board that offers
 * its moves (client/src/components/order-workspace). Until ق-364 the board held a copy that a
 * guard compared.
 */
export const ORDER_STATUSES = [
  "new",
  "processing",
  "preparation",
  "out_for_delivery",
  "completed",
  "cancelled",
  "rejected",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Where each status may go next. */
export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  new: ["processing", "cancelled", "rejected"],
  processing: ["preparation", "cancelled"],
  preparation: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["completed", "returned"],
  completed: ["returned"],
  cancelled: [],
  rejected: [],
  returned: [],
};

/**
 * Statuses with no outgoing edge — DERIVED from the table, so the two can never drift. Moving
 * a batch into one cannot be undone from the board, so the bulk bar asks first for exactly
 * these targets; md1.integration.mjs asserts the set.
 */
export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ORDER_STATUSES.filter(
  (status) => ORDER_TRANSITIONS[status].length === 0
);
