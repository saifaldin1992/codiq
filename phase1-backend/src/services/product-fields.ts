/**
 * A product's structured fields, read from a request body — split from product-catalog.service
 * (oversized) when the brand (ideas study ك-3) joined the product payload.
 */
import type { Prisma, Product } from "@prisma/client";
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

/** ق-531: what the product says beside its name; a field not sent is left as it is. */
export function productTexts(body: Record<string, unknown>) {
  const fields = {
    attributes: parseProductAttributes(body.attributes),
    specs: body.specs as Prisma.InputJsonValue | undefined,
    seoTitle: body.seoTitle as string | null | undefined,
    seoDescription: body.seoDescription as string | null | undefined,
  };
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  ) as Partial<typeof fields>;
}

/** The specs as rows, in the order they were written; anything else stored there is left out. */
export const specRows = (value: unknown): { name: string; value: string }[] =>
  Array.isArray(value)
    ? value.filter(
        (row): row is { name: string; value: string } =>
          typeof row?.name === "string" && typeof row?.value === "string"
      )
    : [];

type Texts = Pick<Product, "attributes" | "specs" | "seoTitle" | "seoDescription">;
export const textsPayload = (product: Texts) => ({
  attributes: product.attributes,
  specs: specRows(product.specs),
  seoTitle: product.seoTitle,
  seoDescription: product.seoDescription,
});

/** A copy says the same about itself; what a search engine shows is each product's own. */
export const copiedTexts = (product: Texts) => ({
  attributes: product.attributes as Prisma.InputJsonValue,
  specs: product.specs as Prisma.InputJsonValue,
});
