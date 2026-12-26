/** ق-534 — starting a stock count, writing what is on the shelf, and why it differs. */
import { z } from "zod";
import { COUNT_REASONS } from "../../../../shared/merchant/stock-count.js";
import { optionalSearchNeedleSchema } from "./search.schema.js";

/** Null counts the whole store. */
export const startCountSchema = z.object({ categoryId: z.string().uuid().nullable() }).strict();
/** Null: he has not counted it after all. */
export const countLineSchema = z
  .object({ counted: z.number().int().min(0).max(1_000_000).nullable() })
  .strict();
export const countReasonSchema = z.object({ reason: z.enum(COUNT_REASONS) }).strict();
export const countParamsSchema = z.object({ countId: z.string().uuid() }).passthrough();
export const countLineParamsSchema = countParamsSchema.extend({ variantId: z.string().uuid() });
export const countLinesQuerySchema = z.object({
  q: optionalSearchNeedleSchema,
  left: z.enum(["true", "false"]).default("false"),
  limit: z.unknown().optional(),
  cursor: z.unknown().optional(),
});
export type CountLinesQuery = z.infer<typeof countLinesQuerySchema>;
