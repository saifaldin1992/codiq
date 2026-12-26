import { z } from "zod";

/** The most an order may total, so the most the amount can ask for. */
const MAX_AMOUNT_IQD = 2_000_000_000;

/** ق-524 — «توصيل مجاني فوق مبلغ»: the amount, or null for none. */
export const freeDeliverySchema = z
  .object({ fromIqd: z.number().int().min(1).max(MAX_AMOUNT_IQD).nullable() })
  .strict();
