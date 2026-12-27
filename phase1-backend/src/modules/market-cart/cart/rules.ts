/**
 * The market cart — rules. Split verbatim from cart.service.ts (review batch 2, ت-١٥);
 * cart.service.ts re-exports what it always exported.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../../db/prisma.js";
import { HttpError } from "../../../auth/auth.errors.js";

const MAX_LINE_QUANTITY = 99;

export const MAX_LINES = 100;

export async function cartFor(
  shopperId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
) {
  return client.marketCart.upsert({
    where: { shopperId },
    update: {},
    create: { shopperId },
    select: { id: true, version: true },
  });
}

type VariantFacts = {
  id: string;
  productId: string;
  storeId: string;
  priceIqd: number;
  stockQuantity: number;
  isActive: boolean;
  product: {
    isActive: boolean;
    deletedAt: Date | null;
    maxPerOrder: number | null;
    isPreorder: boolean;
    name: string;
    images: { id: string }[];
    store: { marketStatus: string; isActive: boolean; status: string };
  };
};

/** A suspended or closed store is out of the market, whatever its listing says. */
export const CLOSED_STORE_STATUSES = new Set(["suspended", "closed"]);

export const VARIANT_FACTS = {
  id: true,
  productId: true,
  storeId: true,
  priceIqd: true,
  stockQuantity: true,
  isActive: true,
  product: {
    select: {
      isActive: true,
      deletedAt: true,
      maxPerOrder: true,
      isPreorder: true,
      name: true,
      images: { select: { id: true }, take: 1 },
      store: { select: { marketStatus: true, isActive: true, status: true } },
    },
  },
} as const;

/** Stock that is not already spoken for by an open order. */
async function availableOf(
  client: Prisma.TransactionClient | typeof prisma,
  variantId: string,
  stockQuantity: number
) {
  const reserved = await client.inventoryReservation.aggregate({
    where: { variantId, status: "active" },
    _sum: { quantity: true },
  });
  return Math.max(0, stockQuantity - (reserved._sum.quantity ?? 0));
}

export function assertSellable(variant: VariantFacts | null): asserts variant is VariantFacts {
  if (
    !variant ||
    !variant.isActive ||
    !variant.product.isActive ||
    variant.product.deletedAt ||
    !variant.product.images.length || // ق-542
    variant.product.store.marketStatus !== "listed" ||
    !variant.product.store.isActive ||
    CLOSED_STORE_STATUSES.has(variant.product.store.status)
  ) {
    throw new HttpError(404, "PRODUCT_NOT_FOUND", "هذا المنتج غير متوفّر حالياً.");
  }
}

export async function addonsTotal(
  client: Prisma.TransactionClient | typeof prisma,
  productId: string,
  addonIds: string[]
) {
  if (!addonIds.length) return 0;
  const rows = await client.productAddon.findMany({
    where: { id: { in: addonIds }, productId, isActive: true },
    select: { priceIqd: true },
  });
  if (rows.length !== addonIds.length)
    throw new HttpError(422, "ADDON_UNAVAILABLE", "إحدى الإضافات المختارة غير متاحة لهذا المنتج.");
  return rows.reduce((sum, row) => sum + row.priceIqd, 0);
}

const shortOf = (stock: number, available: number) => {
  if (!stock) return "نفد هذا الخيار.";
  if (available === stock) return `المتوفّر من هذا الخيار ${stock} فقط.`;
  return `المتوفّر من هذا الخيار ${stock}، وفي سلتك منه ${stock - available}.`;
};

/**
 * The line would hold `quantity`: within 99, within the product's per-order cap (all its variants
 * together), within stock unless pre-order.
 */
export async function assertQuantity(
  client: Prisma.TransactionClient | typeof prisma,
  cartId: string,
  variant: VariantFacts,
  quantity: number,
  exceptLineId: string | null
) {
  if (quantity > MAX_LINE_QUANTITY)
    throw new HttpError(
      422,
      "INVALID_CART_QUANTITY",
      `الحدّ الأقصى ${MAX_LINE_QUANTITY} قطعة في السطر الواحد.`
    );
  if (variant.product.maxPerOrder) {
    const others = await client.marketCartItem.aggregate({
      where: {
        cartId,
        productId: variant.productId,
        ...(exceptLineId ? { id: { not: exceptLineId } } : {}),
      },
      _sum: { quantity: true },
    });
    if ((others._sum.quantity ?? 0) + quantity > variant.product.maxPerOrder) {
      throw new HttpError(
        422,
        "ORDER_LIMIT_EXCEEDED",
        `الحدّ الأقصى لهذا المنتج ${variant.product.maxPerOrder} لكل طلب.`,
        { maxPerOrder: variant.product.maxPerOrder }
      );
    }
  }
  if (!variant.product.isPreorder) {
    // ق-543: the option's other lines (with other add-ons) take from the same stock.
    const held = await client.marketCartItem.aggregate({
      where: {
        cartId,
        variantId: variant.id,
        ...(exceptLineId ? { id: { not: exceptLineId } } : {}),
      },
      _sum: { quantity: true },
    });
    const stock = await availableOf(client, variant.id, variant.stockQuantity);
    const available = Math.max(0, stock - (held._sum.quantity ?? 0));
    if (available < quantity)
      throw new HttpError(422, "INSUFFICIENT_AVAILABLE_STOCK", shortOf(stock, available), {
        available,
      });
  }
}
