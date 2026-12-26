/** ق-515 — what an order's own row carries of the question «is his number confirmed?». */
export type PhoneResult = "confirmed" | "unconfirmed";

/** Undefined, and no row: nobody asked for a code when it was placed. */
export const checkRow = (result: PhoneResult | undefined) =>
  result ? { create: { result } } : undefined;
