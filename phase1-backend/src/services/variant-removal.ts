/**
 * When an option of a product may leave, and how it does (moved here from product-catalog.service).
 * One a past order names never leaves: it is switched off instead, and the order keeps reading it.
 */
import type { Prisma } from "@prisma/client";
import { cartInUse, emptyIdleCarts } from "./soft-delete/live-cart.js";

type Reader = Pick<Prisma.TransactionClient, "orderItem" | "inventoryReservation" | "cartItem">;
type VariantHold = "order" | "cart" | null;

/** What holds the option back: a past order or reservation, or a cart somebody shops with now. */
export async function variantHold(db: Reader, variantId: string): Promise<VariantHold> {
  const inOrders = await db.orderItem.count({ where: { variantId } });
  const reserved = await db.inventoryReservation.count({ where: { variantId } });
  if (inOrders || reserved) return "order";
  const inCarts = await db.cartItem.count({ where: { variantId, cart: cartInUse() } });
  return inCarts ? "cart" : null;
}

/**
 * Market carts holding it lose the line by cascade; their version moves too, so a market checkout
 * started on the old cart is refused rather than paying for a cart that changed under it.
 */
export async function dropVariant(
  tx: Prisma.TransactionClient,
  storeId: string,
  variantId: string
) {
  const marketCarts = await tx.marketCartItem.findMany({
    where: { variantId },
    select: { cartId: true },
    distinct: ["cartId"],
  });
  await emptyIdleCarts(tx, { variantId, storeId });
  await tx.productVariant.delete({ where: { id: variantId } });
  if (marketCarts.length)
    await tx.marketCart.updateMany({
      where: { id: { in: marketCarts.map((row) => row.cartId) } },
      data: { version: { increment: 1 } },
    });
}
