/** zod shapes for the market catalog: the product list's query, and what the merchant edits. */
import { z } from "zod";
import {
  PRODUCT_CONDITIONS,
  PRODUCT_TAGS,
  productAddonsSchema,
  productMarketFieldsSchema,
} from "../../http/schemas/product-details.schema.js";

export const MARKET_PRODUCT_SORTS = [
  "relevance",
  "recommended",
  "newest",
  "price_asc",
  "price_desc",
  "rating",
  "best_selling",
  "trending",
  "discount",
] as const;
export type MarketProductSort = (typeof MARKET_PRODUCT_SORTS)[number];
const SALES_PERIODS = ["day", "week", "month", "quarter"] as const;

const uuidList = (max: number) =>
  z
    .string()
    .max(max * 37)
    .optional()
    .transform((value) =>
      value
        ? value
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean)
        : undefined
    )
    .refine(
      (value) =>
        value === undefined ||
        (value.length <= max &&
          value.every((part) =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(part)
          )),
      { message: "قائمة الأرقام غير صحيحة" }
    );
const flag = z
  .enum(["1", "true", "0", "false"])
  .optional()
  .transform((value) => value === "1" || value === "true");
const price = z.coerce.number().int().min(0).max(2_147_483_647).optional();

export const marketProductQuerySchema = z
  .object({
    q: z.string().trim().max(80).optional(),
    sort: z.enum(MARKET_PRODUCT_SORTS).optional(),
    period: z.enum(SALES_PERIODS).optional().default("month"),
    category: z.string().trim().max(60).optional(),
    store: z.string().trim().max(120).optional(),
    deliverTo: z.string().trim().max(40).optional(),
    minPrice: price,
    maxPrice: price,
    discount: z.enum(["any", "30", "50"]).optional(),
    rating: z.enum(["3", "excellent"]).optional(),
    condition: z.enum(PRODUCT_CONDITIONS).optional(),
    tag: z.enum(PRODUCT_TAGS).optional(),
    preorder: flag,
    inStock: flag,
    exclude: z.string().uuid().optional(),
    // Marketplace M3: a curated collection, a mall's stores, explicit products («شاهدته مؤخراً»),
    // products like these («مقترح لك»), and the ones running out.
    collection: z.string().trim().max(60).optional(),
    mall: z.string().trim().max(60).optional(),
    brand: z.string().trim().max(60).optional(),
    ids: uuidList(24),
    relatedTo: uuidList(10),
    sellsFast: flag,
    cursor: z.string().max(512).optional(),
    limit: z.unknown().optional(),
  })
  .refine(
    (value) =>
      value.minPrice === undefined ||
      value.maxPrice === undefined ||
      value.minPrice <= value.maxPrice,
    { message: "أقلّ سعر أكبر من أعلى سعر", path: ["minPrice"] }
  )
  .refine((value) => value.maxPrice === undefined || value.maxPrice > 0, {
    message: "أعلى سعر يجب أن يكون أكبر من صفر",
    path: ["maxPrice"],
  });
export type MarketProductQuery = z.infer<typeof marketProductQuerySchema>;

export const categoryMappingSchema = z.object({
  marketCategoryId: z.number().int().positive().nullable(),
});

/** What «بيانات السوق» saves of a product; the add-ons are left as they are when not sent. */
export const marketProductSaveSchema = productMarketFieldsSchema.and(productAddonsSchema.partial());
