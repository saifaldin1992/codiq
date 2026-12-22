/** ق-409, ق-410 — how money moves between Codiq and a merchant; the database checks this list. */
export const ACCOUNT_PAYMENT_METHODS = [
  "cash",
  "zaincash",
  "asiahawala",
  "fib",
  "qicard",
  "bank_transfer",
  "other",
] as const;
export type AccountPaymentMethod = (typeof ACCOUNT_PAYMENT_METHODS)[number];
