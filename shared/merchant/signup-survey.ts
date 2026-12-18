/**
 * Ideas study ع-14 — the answers the survey before signup may give. One list for the landing
 * form and the server (and the database CHECK in migration signup_survey), so they never drift.
 */
export const SALES_CHANNELS = [
  "instagram",
  "facebook",
  "tiktok",
  "whatsapp",
  "shop",
  "platform",
  "nowhere",
] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];

export const MONTHLY_ORDER_BANDS = ["none", "1-50", "51-300", "300+"] as const;
export type MonthlyOrderBand = (typeof MONTHLY_ORDER_BANDS)[number];
