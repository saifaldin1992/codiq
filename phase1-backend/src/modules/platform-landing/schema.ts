/** Ideas study ع-13 — a merchant's words for the landing page, as the owner writes them in. */
import { z } from "zod";

export const testimonialSchema = z.object({
  authorName: z.string().trim().min(1).max(60),
  storeName: z.string().trim().min(1).max(60),
  quote: z.string().trim().min(10).max(400),
  isPublished: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0),
});
export type TestimonialInput = z.infer<typeof testimonialSchema>;

export const testimonialParamsSchema = z.object({ testimonialId: z.string().uuid() }).passthrough();
