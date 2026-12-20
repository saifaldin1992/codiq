/**
 * ق-365 — «موثوقيّة الزبون»: the record the server computes
 * (phase1-backend/src/modules/customer-reliability/service.ts) and the screens show
 * (client/src/components/reliability/). A percentage and counts — never a store or a product.
 */
export type ReliabilityRecord = {
  rated: boolean;
  receivedPercent: number | null;
  level: "trusted" | "caution" | "risky" | null;
  orders: number;
  delivered: number;
  refused: number;
  returnedAfter: number;
};
