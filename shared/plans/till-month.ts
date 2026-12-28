/**
 * ق-560 — how near a merchant is to his plan's till sales for the month: he is told with twenty
 * left, and with five. The sale that fills the month is not the last: the till sells on to the end
 * of that day, and only then is it closed until the next month.
 */
export const SALES_LEFT = { near: 20, last: 5 } as const;

export type TillLevel = "near" | "last" | "reached" | "closed";

export function salesLevel(used: number, limit: number): Exclude<TillLevel, "closed"> | null {
  const left = limit - used;
  if (left <= 0) return "reached";
  if (left <= SALES_LEFT.last) return "last";
  return left <= SALES_LEFT.near ? "near" : null;
}
