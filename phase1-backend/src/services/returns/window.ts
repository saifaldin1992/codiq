/**
 * ق-315 — how long after delivery a return may be asked: the store's own window (7 days by
 * default), never past the finance window. The CHECK on `stores.return_window_days` holds the
 * same bound; the clamp here keeps a deadline honest even if the two ever drift.
 */
import { RETURN_REVERSAL_WINDOW_DAYS } from "../finance/ledger.js";

const DAY_MS = 86_400_000;

export function returnDeadline(deliveredAt: Date, storeWindowDays: number): Date {
  const days = Math.min(Math.max(storeWindowDays, 1), RETURN_REVERSAL_WINDOW_DAYS);
  return new Date(deliveredAt.valueOf() + days * DAY_MS);
}

export const RETURN_KINDS = ["refund", "exchange"] as const;
export type ReturnKind = (typeof RETURN_KINDS)[number];
