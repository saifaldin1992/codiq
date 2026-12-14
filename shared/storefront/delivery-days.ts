/**
 * Ideas study ج-7 — how long delivery takes to a governorate, as the merchant set it beside the
 * fee. The window travels with the fee wherever the fee is quoted; a governorate without one
 * says nothing rather than a guess.
 */
export type DeliveryDays = { min: number; max: number };

/** `{ days }` off a delivery-rate row, to spread into a quote — or nothing when none is set. */
export function withDays(row: {
  minDays: number | null;
  maxDays: number | null;
}): { days?: DeliveryDays } {
  return row.minDays !== null && row.maxDays !== null
    ? { days: { min: row.minDays, max: row.maxDays } }
    : {};
}
