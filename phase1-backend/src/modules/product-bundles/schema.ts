/**
 * Ideas study م-4 — a bundle as the merchant writes it: a name, a price, two to ten different
 * products each with how many go in. Shapes only; the prices and the store are the service's.
 */
import { z } from "zod";

export const bundleSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).nullable().optional(),
    priceIqd: z.number().int().min(1).max(100_000_000),
    isActive: z.boolean().default(true),
    items: z
      .array(
        z
          .object({ variantId: z.string().uuid(), quantity: z.number().int().min(1).max(99) })
          .strict()
      )
      .min(2)
      .max(10)
      .refine((items) => new Set(items.map((item) => item.variantId)).size === items.length, {
        message: "كلّ منتج مرّة واحدة في الحزمة — ارفع كمّيّته بدل تكراره.",
      }),
  })
  .strict();

export type BundleInput = z.infer<typeof bundleSchema>;

export const bundleParamsSchema = z.object({ bundleId: z.string().uuid() }).passthrough();
