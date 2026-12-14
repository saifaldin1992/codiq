/** Ideas study ك-3 — the platform's brands: a name, an address in the market, and a logo. */
import { z } from "zod";

const SLUG_RULE = "العنوان أحرف إنجليزيّة صغيرة وأرقام وشَرطات مفردة بينها فقط.";

export const platformBrandSchema = z.object({
  name: z.string().trim().min(1).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(60)
    // the database's platform_brands_slug_shape, said without a nested quantifier
    .regex(/^[a-z0-9-]+$/, SLUG_RULE)
    .refine((slug) => !/^-|-$|--/.test(slug), SLUG_RULE),
});
export type PlatformBrandInput = z.infer<typeof platformBrandSchema>;

export const platformBrandParamsSchema = z.object({ brandId: z.string().uuid() }).passthrough();

export const platformBrandListSchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.unknown().optional(),
});

/** The merchant's search box when linking his brand: a few letters of the name. */
export const platformBrandSearchSchema = z.object({ q: z.string().trim().max(60).default("") });

export const brandLinkSchema = z.object({ platformBrandId: z.string().uuid().nullable() });
