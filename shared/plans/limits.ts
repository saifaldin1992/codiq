/**
 * ق-558 — «بلا حد»: a count a plan does not limit is stored as the largest whole number its
 * column holds, so every check that compares with a limit reads it as any other, and a screen
 * writes the words instead of the number.
 */
export const UNLIMITED = 2_147_483_647;
export const isUnlimited = (limit: number) => limit >= UNLIMITED;

/** The counts that may have no limit. Storage and codes cost money each, so they may not. */
export const MAY_BE_UNLIMITED: readonly string[] = [
  "max_stores",
  "max_products",
  "max_categories",
  "max_staff",
  "max_monthly_orders",
  "max_monthly_sales",
];

/** Its price and numbers are agreed with each merchant: what is written is where it starts. */
export const BY_AGREEMENT_PLAN = "custom";

/** «بلا حد» is for ordinary use: past this many orders in a month the owner hears of it. */
export const NATURAL_USE_ORDERS = 5000;
