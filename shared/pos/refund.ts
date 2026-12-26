/**
 * ق-522 — what the customer gets back for the pieces he returns: what he really paid for them.
 * Written once for the till that shows the amount and the server that records it.
 *
 * The sum is over everything returned from the receipt so far, less what was already given back,
 * so the last piece brings the whole to exactly what was paid, however many times he came.
 */
type SoldLine = { quantity: number; unitPriceIqd: number };
/** The smallest note in a drawer. */
const NOTE_IQD = 250;

export function refundIqd(sale: {
  totalIqd: number;
  refundedIqd: number;
  /** Each line of the receipt, with the pieces returned from it before and now. */
  lines: (SoldLine & { back: number })[];
}): number {
  const worth = (pieces: (line: SoldLine & { back: number }) => number) =>
    sale.lines.reduce((sum, line) => sum + pieces(line) * line.unitPriceIqd, 0);
  const sold = worth((line) => line.quantity);
  const back = worth((line) => line.back);
  const all = sale.lines.every((line) => line.back === line.quantity);
  const share = Math.round((back * sale.totalIqd) / (sold || 1) / NOTE_IQD) * NOTE_IQD;
  const due = all ? sale.totalIqd : sold === sale.totalIqd ? back : share;
  return Math.max(0, Math.min(due, sale.totalIqd) - sale.refundedIqd);
}

/** Why a customer at the counter brings it back, in the order the till shows them. */
export const TILL_RETURN_REASONS = [
  "changed_mind",
  "defective",
  "wrong_size",
  "wrong_item_sent",
  "other",
] as const;
export type TillReturnReason = (typeof TILL_RETURN_REASONS)[number];
