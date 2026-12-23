/**
 * Ideas study ج-2 — the merchant's costs. A cost is whole dinars, 0 to a billion; `null` clears
 * it (the merchant no longer wants to track that variant).
 */
import { z } from "zod";

export const variantCostSchema = z.number().int().min(0).max(1_000_000_000).nullable();

export const setVariantCostsSchema = z.object({
  costs: z
    .array(z.object({ variantId: z.string().uuid(), costIqd: variantCostSchema }))
    .min(1)
    .max(100),
});
