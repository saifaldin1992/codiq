/**
 * ق-479 — what a till's ticket sold, by the catalog as it is now. The sale happened at the counter,
 * so it is recorded whatever became of the product since: one in the bin is still what was sold;
 * one removed for good keeps the name the till printed, and there is no stock left to take.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";

type Tx = Prisma.TransactionClient;
type Line = { variantId: string; quantity: number; unitPriceIqd: number; name?: string };

const SOLD = {
  id: true,
  productId: true,
  sku: true,
  name: true,
  priceIqd: true,
  product: { select: { name: true, digitalKind: true } },
} satisfies Prisma.ProductVariantSelect;
type SoldVariant = Prisma.ProductVariantGetPayload<{ select: typeof SOLD }>;

export async function soldVariants(tx: Tx, storeId: string, lines: Line[]) {
  const variants = await tx.productVariant.findMany({
    where: { id: { in: lines.map((line) => line.variantId) }, storeId },
    select: SOLD,
  });
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  for (const line of lines) {
    const variant = byId.get(line.variantId);
    // A code is shown on the buyer's order page, and a till sale has none.
    if (variant ? variant.product.digitalKind === "codes" : !line.name)
      throw new HttpError(422, "VARIANT_NOT_FOUND", "أحد الأصناف غير موجود في هذا المتجر.");
  }
  return byId;
}

/** One line of the till's order. */
export function soldItem(line: Line, variant: SoldVariant | undefined) {
  return {
    productId: variant?.productId ?? null,
    variantId: variant?.id ?? null,
    sku: variant?.sku ?? null,
    productName: variant?.product.name ?? line.name ?? "",
    variantName: variant?.name ?? null,
    quantity: line.quantity,
    unitPriceIqd: line.unitPriceIqd,
    lineTotalIqd: line.quantity * line.unitPriceIqd,
  };
}
