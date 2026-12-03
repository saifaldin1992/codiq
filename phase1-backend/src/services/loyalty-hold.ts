/**
 * LOY-2 — A STORE'S POINTS WAIT OUT THE RETURN WINDOW BEFORE THEY CAN BE SPENT.
 *
 * Points are earned the moment an order completes, but the order can still be returned for
 * RETURN_REVERSAL_WINDOW_DAYS, and the return claws them back. A shopper who spent them in between
 * left a deficit only his future awards could settle: buy, spend the points here, return the
 * order. The market's own points already wait; a store's points now wait the same way: a lot
 * younger than the window is held, shown as «قيد التأكيد», and not offered at the till. Nothing is
 * withheld from the balance itself, only from spending.
 *
 * `holdDays` is a hook rather than a literal so a suite can exercise spending without waiting two
 * weeks; production never touches it.
 */
import { RETURN_REVERSAL_WINDOW_DAYS } from "./finance/ledger.js";

export const loyaltyHoldHooks: { holdDays: number } = { holdDays: RETURN_REVERSAL_WINDOW_DAYS };

type Lot = { points: number; earnedAt: Date };

export function spendableHolding<L extends Lot>(
  holding: { lots: L[]; points: number },
  now: Date = new Date()
) {
  const holdMs = loyaltyHoldHooks.holdDays * 86_400_000;
  const cutoff = now.valueOf() - holdMs;
  /** Mature lots, oldest first: the only ones redemption walks. */
  const lots = holding.lots.filter((lot) => lot.earnedAt.valueOf() <= cutoff);
  const held = holding.lots.filter((lot) => lot.earnedAt.valueOf() > cutoff);
  const pending = held.reduce((total, lot) => total + lot.points, 0);
  const firstHeld = held.length ? Math.min(...held.map((lot) => lot.earnedAt.valueOf())) : null;
  return {
    lots,
    /** What he may spend now. */
    spendable: Math.max(0, holding.points - pending),
    /** Held until each lot's window closes. */
    pending,
    /** When the oldest held lot becomes spendable. */
    nextReleaseAt: firstHeld === null ? null : new Date(firstHeld + holdMs),
  };
}
