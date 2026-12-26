/** ق-522 — what the server says of a receipt, and what the cashier picked of it. */
import { lineName } from "@/lib/line-name";
import { refundIqd, type TillReturnReason } from "@shared/pos/refund";

export type SaleLine = {
  itemId: string;
  name: string;
  variantName: string | null;
  quantity: number;
  returned: number;
  unitPriceIqd: number;
};
export type Sale = {
  orderId: string;
  number: string;
  soldAt: string;
  totalIqd: number;
  discountIqd: number;
  refundedIqd: number;
  pieces: number;
  closed: boolean;
  lines: SaleLine[];
};
export type Pick = { quantity: number; damaged: boolean };
export type Picks = Record<string, Pick>;
export type Made = {
  sale: Sale;
  picks: Picks;
  reason: TillReturnReason;
  refundIqd: number;
  at: string;
};

export const labelOf = (line: SaleLine) => lineName(line.name, line.variantName);
export const picked = (picks: Picks, line: SaleLine): Pick =>
  picks[line.itemId] ?? { quantity: 0, damaged: false };

export function countOf(sale: Sale, picks: Picks, damaged: boolean) {
  const those = sale.lines.map((line) => picked(picks, line)).filter((p) => p.damaged === damaged);
  return those.reduce((sum, pick) => sum + pick.quantity, 0);
}

/** The amount the cashier hands over; the server works it out again and must agree. */
export function owed(sale: Sale, picks: Picks) {
  const lines = sale.lines.map((line) => {
    return { ...line, back: line.returned + picked(picks, line).quantity };
  });
  return refundIqd({ totalIqd: sale.totalIqd, refundedIqd: sale.refundedIqd, lines });
}
