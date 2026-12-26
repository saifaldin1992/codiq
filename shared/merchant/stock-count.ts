/** ق-534 — the count of the shelf, as the server answers it and the screen shows it. */

/** Why a count differs from the number Codiq held: not known, damaged, lost, a wrong entry. */
export const COUNT_REASONS = ["unknown", "damaged", "lost", "entry"] as const;
export type CountReason = (typeof COUNT_REASONS)[number];

export type StockCountTotals = {
  /** Lines to count, and how many of them are counted. */
  lines: number;
  counted: number;
  matched: number;
  /** Lines that differ, and the pieces under and over. */
  different: number;
  missing: number;
  extra: number;
  /** Lines that differ and were left as they were, once the count is done. */
  left: number;
};

export type StockCountView = StockCountTotals & {
  id: string;
  /** Null: the whole store. */
  categoryName: string | null;
  status: "open" | "done" | "cancelled";
  startedAt: string;
};

/** A line while he counts: Codiq's own number is not in it. */
export type CountLine = {
  variantId: string;
  name: string;
  option: string | null;
  sku: string;
  counted: number | null;
};

export type CountDifference = CountLine & {
  counted: number;
  /** What Codiq held on the shelf when it was counted. */
  onShelf: number;
  reason: CountReason;
  corrected: boolean;
};
