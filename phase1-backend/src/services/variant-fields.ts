/**
 * A variant's free-form fields, read from a request body: the options object (ق-203) and the
 * colour swatch (ideas study ك-2) and the quantity note (ع-9). Each returns undefined when
 * the body leaves the field out, so a PATCH keeps what is stored.
 */
import type { Prisma, ProductVariant } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";

export function variantOptions(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new HttpError(422, "INVALID_INPUT", "خصائص الخيار غير صالحة.");
  if (JSON.stringify(value).length > 2000)
    throw new HttpError(422, "INVALID_INPUT", "خصائص الخيار حتى 2000 حرف.");
  return value as Prisma.InputJsonObject;
}

/** `#rrggbb` (any case, stored lower-case), or null to clear it. */
export function variantSwatch(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value))
    throw new HttpError(422, "INVALID_INPUT", "لون الخيار يُكتب بصيغة #rrggbb.");
  return value.toLowerCase();
}

/** ع-9: «5×5 مل» — trimmed, up to 40 characters; null or an empty note clears it. */
export function variantQuantityNote(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value !== "string") throw new HttpError(422, "INVALID_INPUT", "وصف الكمّيّة نصّ.");
  const note = value.trim();
  if (note.length > 40) throw new HttpError(422, "INVALID_INPUT", "وصف الكمّيّة حتى 40 حرفاً.");
  return note || null;
}

/** A variant as the merchant's catalog routes return it. */
export function variantPayload(variant: ProductVariant) {
  return {
    id: variant.id,
    productId: variant.productId,
    sku: variant.sku,
    name: variant.name,
    priceIqd: variant.priceIqd,
    stockQuantity: variant.stockQuantity,
    lowStockThreshold: variant.lowStockThreshold,
    isLowStock: variant.isLowStock,
    isDefault: variant.isDefault,
    isActive: variant.isActive,
    position: variant.position,
    options: variant.options,
    swatch: variant.swatch,
    quantityNote: variant.quantityNote,
  };
}
