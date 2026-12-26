/**
 * ق-531 — what a product says about itself beside its description: its specs, written once for the
 * store and the market, and what a search engine shows. Null or empty: the product's own words.
 */
import { z } from "zod";

export const productSpecsSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(40),
      value: z.string().trim().min(1).max(120),
    })
  )
  .max(30);

const written = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `حتى ${max} حرفاً.`)
    .nullable()
    .transform((value) => value || null)
    .optional();

export const productTextFields = {
  specs: productSpecsSchema.optional(),
  seoTitle: written(70),
  seoDescription: written(160),
};
