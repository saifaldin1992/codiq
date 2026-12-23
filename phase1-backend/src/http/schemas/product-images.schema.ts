/** ق-478 — the pictures of a product already saved: which one goes, and the order they stand in. */
import { z } from "zod";

export const productImageParamsSchema = z
  .object({ productId: z.string().uuid(), imageId: z.string().uuid() })
  .passthrough();

export const productImagesParamsSchema = z.object({ productId: z.string().uuid() }).passthrough();

/** Every picture of the product, once each; the service says which list is the product's own. */
export const productImageOrderSchema = z.object({
  imageIds: z.array(z.string().uuid()).min(1).max(100),
});
