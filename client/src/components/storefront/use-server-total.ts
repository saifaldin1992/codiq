/**
 * ق-464 — the page adds up the total and the server charges its own. When the two differ the order
 * is refused with the server's sums; from then on this very order shows those, so the next press
 * agrees to them. `order` is everything he chose: anything that changes, and the page's own sum is
 * back. (The fee and the prices it re-reads may be a minute old: public answers are cached.)
 */
import { useState } from "react";
import { StorefrontApiError } from "@/lib/storefront-api";

export type ServerSums = { totalIqd: number; deliveryFeeIqd: number };

/** The sums an `ORDER_TOTAL_CHANGED` refusal names, or null for any other error. */
export function sumsIn(error: unknown): ServerSums | null {
  if (!(error instanceof StorefrontApiError) || error.code !== "ORDER_TOTAL_CHANGED") return null;
  return error.details as ServerSums;
}

export function useServerTotal() {
  const [told, setTold] = useState<{ order: string; sums: ServerSums } | null>(null);
  return {
    toldFor: (order: string) => (told?.order === order ? told.sums : null),
    tellTotal: (order: string, sums: ServerSums) => setTold({ order, sums }),
  };
}
