/** ق-532 — the products table and its bulk price change. */
import { z } from "zod";
import { optionalSearchNeedleSchema } from "./search.schema.js";

const INT32_MAX = 2_147_483_647;
const price = z.number().int().min(0).max(INT32_MAX, "القيمة أكبر من المسموح.");

export const priceTableQuerySchema = z
  .object({ q: optionalSearchNeedleSchema, categoryId: z.string().uuid().optional() })
  .passthrough();

/**
 * Every price is sent beside the one the merchant saw, so nothing is written over a price that
 * moved meanwhile; undoing is the same request the other way round.
 */
export const priceChangesSchema = z.object({
  products: z
    .array(
      z.object({
        productId: z.string().uuid(),
        /** The crossed-out price it has afterwards; null when the new price passes it. */
        compareAtPriceIqd: z.number().int().positive().max(INT32_MAX).nullable(),
        variants: z
          .array(z.object({ variantId: z.string().uuid(), wasIqd: price, toIqd: price }))
          .min(1)
          .max(200),
      })
    )
    .min(1)
    .max(200, "عدّل ٢٠٠ منتج في المرة الواحدة."),
});
export type PriceChange = z.infer<typeof priceChangesSchema>["products"][number];
