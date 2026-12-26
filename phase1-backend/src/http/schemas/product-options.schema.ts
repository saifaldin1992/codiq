/**
 * ق-530 — the sizes and colours of a product, sent as the whole list of combinations it should
 * have. A combination names a size, a colour, or both; the server writes its code.
 */
import { z } from "zod";

const INT32_MAX = 2_147_483_647;
const whole = z.number().int().min(0).max(INT32_MAX, "القيمة أكبر من المسموح.");
const word = z.string().trim().min(1).max(40);

const combination = z
  .object({
    size: word.optional(),
    colour: word.optional(),
    swatch: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "لون الخيار يُكتب بصيغة #rrggbb.")
      .nullable()
      .optional(),
    priceIqd: whole,
    /** Written for a combination the product does not have yet; stock then has its own door. */
    stockQuantity: whole.default(0),
    isActive: z.boolean().default(true),
  })
  .refine((row) => row.size || row.colour, "اكتب قياساً أو لوناً لكل تركيبة.");

export const productOptionsParamsSchema = z.object({ productId: z.string().uuid() }).passthrough();

export const productOptionsSchema = z.object({
  combinations: z.array(combination).min(1).max(100, "المنتج الواحد يحمل ١٠٠ تركيبة على الأكثر."),
});
export type Combination = z.infer<typeof combination>;
