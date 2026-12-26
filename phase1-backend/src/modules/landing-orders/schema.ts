/**
 * Ideas study م-1 — the inline form on an ad landing page: who, where, which variant, how many.
 * The name, phone and address go through the same checks the guest checkout applies to them.
 */
import { z } from "zod";
import { MAX_CART_QUANTITY } from "../../services/storefront/shared.js";

export const landingOrderSchema = z
  .object({
    variantId: z.string().uuid(),
    quantity: z.number().int().min(1).max(MAX_CART_QUANTITY).default(1),
    fullName: z.unknown().optional(),
    phone: z.unknown().optional(),
    governorate: z.unknown().optional(),
    city: z.unknown().optional(),
    fullAddress: z.unknown().optional(),
    landmark: z.unknown().optional(),
    note: z.unknown().optional(),
    secondPhone: z.unknown().optional(), // ق-526
    expectedTotalIqd: z.number().int().optional(), // ق-464: the total under the form
  })
  .strict();

export type LandingOrderInput = z.infer<typeof landingOrderSchema>;
