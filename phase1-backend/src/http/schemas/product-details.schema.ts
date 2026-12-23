/**
 * What a product keeps beside its name, price and stock: the shape its editor sends, and the one a
 * restored copy is read by (ق-454) — so a copy brings back nothing the editor would refuse.
 */
import { z } from "zod";

export const PRODUCT_TAGS = [
  "original",
  "imported",
  "warranty",
  "limited_edition",
  "exclusive",
  "free_delivery",
  "free_returns",
] as const;
export const PRODUCT_CONDITIONS = ["new", "used", "refurbished"] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ بصيغة YYYY-MM-DD");

export const productMarketFieldsSchema = z
  .object({
    marketCategoryId: z.number().int().positive().nullable(),
    compareAtPriceIqd: z.number().int().positive().max(2_147_483_647).nullable(),
    condition: z.enum(PRODUCT_CONDITIONS),
    tags: z
      .array(z.enum(PRODUCT_TAGS))
      .max(PRODUCT_TAGS.length)
      .transform((tags) => Array.from(new Set(tags))),
    specs: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(40),
          value: z.string().trim().min(1).max(120),
        })
      )
      .max(30),
    isPreorder: z.boolean(),
    preorderReleaseOn: isoDate.nullable(),
    preorderShipsBy: isoDate.nullable(),
    /** Ideas study س-5: optional, so older callers leave it as it is. */
    preorderCap: z.number().int().min(1).max(100_000).nullable().optional(),
    maxPerOrder: z.number().int().min(1).max(99).nullable(),
    /** Marketplace M13a (E6): optional, so older callers leave them as they are. */
    instalmentsEligible: z.boolean().optional(),
    instalmentsCashPrice: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.isPreorder ||
      (value.preorderReleaseOn === null && value.preorderShipsBy === null && !value.preorderCap),
    { message: "تواريخ الطلب المسبق للمنتجات المسبقة فقط", path: ["isPreorder"] }
  )
  .refine(
    (value) =>
      !value.preorderReleaseOn ||
      !value.preorderShipsBy ||
      value.preorderShipsBy >= value.preorderReleaseOn,
    { message: "تاريخ الشحن قبل تاريخ الإصدار", path: ["preorderShipsBy"] }
  )
  .refine(
    (value) => !(value.instalmentsCashPrice === true && value.instalmentsEligible === false),
    { message: "«بسعر الكاش» يحتاج أن يكون المنتج متاحاً بالتقسيط", path: ["instalmentsCashPrice"] }
  );
export type ProductMarketFieldsInput = z.infer<typeof productMarketFieldsSchema>;

/** The whole list of a product's add-ons, as its screen sends it. */
export const productAddonsSchema = z.object({
  addons: z
    .array(
      z.object({
        // Review batch 7, ت-٧: an existing add-on comes back with its id and keeps it.
        id: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(80),
        priceIqd: z.number().int().min(0).max(100_000_000),
        isActive: z.boolean().optional().default(true),
      })
    )
    .max(20),
});

/** Making a product digital, changing what it hands over, or making it physical again. */
export const digitalSettingsSchema = z
  .object({
    kind: z.enum(["codes", "content"]).nullable(),
    content: z.string().trim().min(1).max(2000).nullable().optional(),
  })
  .refine((value) => value.kind !== "content" || Boolean(value.content), {
    message: "اكتب ما يستلمه المشتري (نصّاً أو رابطاً).",
    path: ["content"],
  });
