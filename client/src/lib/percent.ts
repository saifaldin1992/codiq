/** A rate as people write it («2.5») and as it is stored (250: hundredths of a percent). */

import { decimalNumber } from "@/lib/whole-number";

/** Anything outside 0–`max` or finer than 0.01% is refused with null. */
export function percentToBps(text: string, max = 30): number | null {
  const value = decimalNumber(text.replace(",", "."));
  if (value === null || value < 0 || value > max) return null;
  const bps = Math.round(value * 100);
  return Math.abs(bps - value * 100) < 1e-6 ? bps : null;
}

export const bpsAsPercent = (bps: number) => String(bps / 100);
