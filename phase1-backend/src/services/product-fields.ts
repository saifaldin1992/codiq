/**
 * A product's structured fields, read from a request body — split from product-catalog.service
 * (oversized) when the brand (ideas study ك-3) joined the product payload.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { productAttributesSchema } from "../http/schemas/storefront-config.schema.js";

/**
 * ق-199 — typed attribute groups. `undefined` means «leave it»; anything else must be
 * the shape the storefront renders, or the merchant is told which row is wrong.
 */
export function parseProductAttributes(raw: unknown): Prisma.InputJsonValue | undefined {
  if (raw === undefined) return undefined;
  const parsed = productAttributesSchema.safeParse(raw === null ? [] : raw);
  if (!parsed.success)
    throw new HttpError(
      422,
      "INVALID_PRODUCT_ATTRIBUTES",
      "خصائص المنتج غير صالحة: كل مجموعة تحتاج اسماً وصفاً واحداً على الأقل (مفتاح وقيمة)."
    );
  return parsed.data as Prisma.InputJsonValue;
}
