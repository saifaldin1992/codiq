/** ق-535 — arranging the store's categories, and hiding one. */
import { z } from "zod";

/** The whole tree, in the order it should stand. */
export const categoryOrderSchema = z
  .object({ categoryIds: z.array(z.string().uuid()).min(1).max(5000) })
  .strict();
export const categoryHiddenSchema = z.object({ hidden: z.boolean() }).strict();
export const categoryParamsSchema = z.object({ categoryId: z.string().uuid() }).passthrough();
