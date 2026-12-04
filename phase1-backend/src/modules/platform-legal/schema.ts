/** zod shapes for the platform legal pages. */
import { z } from "zod";

export const LEGAL_KINDS = ["terms", "privacy", "merchant_terms"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

export const legalKindSchema = z.enum(LEGAL_KINDS, { message: "نوع صفحة غير معروف" });

export const legalVersionQuerySchema = z.object({
  version: z.coerce.number().int().min(1).max(100_000).optional(),
});

export const legalPublishSchema = z.object({
  title: z.string().trim().min(1, "العنوان مطلوب").max(160, "العنوان طويل جداً"),
  body: z.string().trim().min(20, "النص قصير جداً").max(60_000, "النص طويل جداً"),
});
export type LegalPublishInput = z.infer<typeof legalPublishSchema>;
