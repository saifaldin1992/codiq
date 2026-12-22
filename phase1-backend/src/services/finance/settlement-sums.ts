/**
 * ق-401 — a settlement's sums are bigint in the database, because a period of orders may pass what
 * one order may hold. Everything above the database counts in numbers (exact up to 9×10¹⁵ dinars),
 * so a settlement leaves the database through here: JSON has no bigint to send.
 */
const SUMS = [
  "subtotalIqd",
  "deliveryFeeIqd",
  "loyaltyDiscountIqd",
  "receivedByMerchantIqd",
  "commissionIqd",
  "netPayoutIqd",
  "openingBalanceIqd",
  "closingBalanceIqd",
] as const;

type Sum = (typeof SUMS)[number];
type Numbers<T> = {
  [K in keyof T]: K extends Sum ? Exclude<T[K], bigint> | number : T[K];
};

/** The row (or `_sum`) with each of its sums as a number; what is absent or null stays so. */
export function settlementNumbers<T extends object>(row: T): Numbers<T> {
  const entries = Object.entries(row).map(([key, value]) =>
    typeof value === "bigint" && SUMS.includes(key as Sum) ? [key, Number(value)] : [key, value]
  );
  return Object.fromEntries(entries) as Numbers<T>;
}
