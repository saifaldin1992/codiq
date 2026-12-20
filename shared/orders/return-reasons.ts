/**
 * ق-365 — why an order came back, chosen from a list rather than typed, so it can be counted.
 *
 * Written once for the server that stores it on the «→ returned» event (a database CHECK holds
 * the same codes) and the screen whose menu offers it. Each reason says WHEN it can happen (at the
 * door, or after the parcel was handed over) and whether it is the CUSTOMER's doing: only those
 * count against him in the platform-wide delivery record. A damaged item or a late courier is the
 * shop's or the courier's, and «سبب آخر» is nobody's — counting either would be unfair to him.
 */
const RETURN_REASONS = {
  // At the door: out_for_delivery → returned.
  refused_at_door: { stage: "door", customerFault: true },
  unreachable: { stage: "door", customerFault: true },
  not_at_address: { stage: "door", customerFault: true },
  wrong_address: { stage: "door", customerFault: true },
  no_money: { stage: "door", customerFault: true },
  // Not his doing as far as anyone can tell: someone else may have ordered with his number.
  denies_ordering: { stage: "door", customerFault: false },
  late_delivery: { stage: "door", customerFault: false },
  damaged_in_transit: { stage: "door", customerFault: false },
  courier_issue: { stage: "door", customerFault: false },
  store_withdrew: { stage: "door", customerFault: false },
  // After the hand-over: completed → returned.
  changed_mind: { stage: "after", customerFault: true },
  defective: { stage: "after", customerFault: false },
  not_as_described: { stage: "after", customerFault: false },
  wrong_size: { stage: "after", customerFault: false },
  // Either stage.
  wrong_item_sent: { stage: "any", customerFault: false },
  other: { stage: "any", customerFault: false },
} as const;

export type ReturnReason = keyof typeof RETURN_REASONS;

/** The return the customer asked for and the shop approved: recorded, never offered in the menu. */
export const RETURN_REQUEST_REASON = "return_request";

export const RETURN_REASON_CODES = Object.keys(RETURN_REASONS) as ReturnReason[];

/** The reasons the menu offers for a return from this status, in the list's order. */
export function returnReasonsFrom(fromStatus: string): ReturnReason[] {
  const stage = fromStatus === "out_for_delivery" ? "door" : "after";
  return RETURN_REASON_CODES.filter((code) => {
    const reasonStage: string = RETURN_REASONS[code].stage;
    return reasonStage === stage || reasonStage === "any";
  });
}

/** The codes that count against the customer, at the door and after the hand-over. */
export const CUSTOMER_FAULT_REASONS = {
  door: RETURN_REASON_CODES.filter(
    (code) => RETURN_REASONS[code].customerFault && RETURN_REASONS[code].stage === "door"
  ),
  after: RETURN_REASON_CODES.filter(
    (code) => RETURN_REASONS[code].customerFault && RETURN_REASONS[code].stage === "after"
  ),
};
