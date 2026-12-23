/**
 * ق-478 — which customer carts hold a product back from being removed: one somebody is shopping
 * with now, moved within the last day and not past its own expiry. A cart left longer than that
 * does not: the product goes, and its line leaves that cart.
 */
import type { Prisma } from "@prisma/client";

const CART_IN_USE_HOURS = 24;

export function cartInUse(now = new Date()): Prisma.ShoppingCartWhereInput {
  return {
    status: "active",
    lastActivityAt: { gt: new Date(now.valueOf() - CART_IN_USE_HOURS * 60 * 60 * 1000) },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };
}

/**
 * Takes the lines out of every cart still holding them. The version moves, so a page open on
 * that cart is refused at checkout rather than paying for a cart that changed under it.
 */
export async function emptyIdleCarts(
  tx: Prisma.TransactionClient,
  where: { storeId: string; productId?: string; variantId?: string }
) {
  const lines = await tx.cartItem.findMany({ where, select: { cartId: true } });
  if (!lines.length) return;
  await tx.cartItem.deleteMany({ where });
  await tx.shoppingCart.updateMany({
    where: { id: { in: lines.map((line) => line.cartId) } },
    data: { version: { increment: 1 } },
  });
}
