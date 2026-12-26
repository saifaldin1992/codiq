/**
 * Phase 33 (ق-279) — the store's hand-picked collections. The 60-character title matches the
 * `store_collections_title_length` CHECK; the product cap is the service's constant.
 */
import { z } from "zod";
import { MAX_PINNED } from "../../services/pinned-products.js";
import { MAX_PRODUCTS_PER_COLLECTION } from "../../services/store-collections.service.js";

const title = z.string().trim().min(1, "اكتب اسماً للمجموعة.").max(60, "60 حرفاً على الأكثر.");

export const createStoreCollectionSchema = z.object({ title });

export const updateStoreCollectionSchema = z
  .object({
    title: title.optional(),
    isActive: z.boolean().optional(),
    showInMenu: z.boolean().optional(), // م-7
    position: z.number().int().min(0).max(1000).optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "لا شيء لتغييره.",
  });

const productList = (max: number, tooMany: string) =>
  z.object({
    productIds: z
      .array(z.string().uuid())
      .max(max, tooMany)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "كلّ منتجٍ يُذكر مرّة واحدة.",
      }),
  });

export const collectionProductsSchema = productList(
  MAX_PRODUCTS_PER_COLLECTION,
  `${MAX_PRODUCTS_PER_COLLECTION} منتجاً على الأكثر.`
);

export const pinnedProductsSchema = productList(MAX_PINNED, `${MAX_PINNED} منتجات على الأكثر.`);
