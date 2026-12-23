/**
 * ق-464 — an order is placed at the price the shopper saw, or he is shown the new one first.
 *
 * Two readings of the same rule, both inside the checkout's own transaction:
 *   - a LINE whose live price moved since it was put in the cart (19-د): the cart is corrected
 *     and the refusal names the line with both prices;
 *   - the TOTAL on the button he pressed: a delivery fee, a coupon or a bundle that changed
 *     since the page was drawn is told the same way.
 * It refuses in BOTH directions: neither the shopper nor the merchant is moved without seeing it.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { refusedLine } from "./refused-line.js";

interface MovedLine {
  id: string;
  variantId: string;
  livePriceIqd: number;
  liveAddonsIqd: number;
  /** The line in the refusal's words: which product, what it was, what it is. */
  refusal: ReturnType<typeof refusedLine>;
}

/**
 * Internal signal, never an HTTP shape: the price is checked inside the transaction (under the
 * lock that guards the stock), and the correction must survive that transaction's rollback.
 * Deliberately NOT an HttpError, so the retry loop never mistakes it for contention.
 */
export class CartPriceMoved extends Error {
  constructor(
    readonly cartId: string,
    readonly lines: MovedLine[]
  ) {
    super("CART_PRICE_CHANGED");
    this.name = "CartPriceMoved";
  }
}

interface PricedItem {
  id: string;
  variantId: string;
  quantity: number;
  priceSnapshotIqd: number;
  addonsSnapshotIqd: number;
}
type PricedVariant = {
  priceIqd: number;
  productName: string;
  name: string;
  isDefault: boolean;
  stockQuantity: number;
};

/** Throws CartPriceMoved when any line's snapshot is no longer its live price. */
export function assertLinePrices<Item extends PricedItem>(
  cart: { id: string; items: Item[] },
  variantById: Map<string, PricedVariant>,
  liveAddonsOf: (item: Item) => number
) {
  const moved = cart.items.flatMap((item) => {
    const variant = variantById.get(item.variantId)!;
    const liveAddonsIqd = liveAddonsOf(item);
    if (variant.priceIqd === item.priceSnapshotIqd && liveAddonsIqd === item.addonsSnapshotIqd)
      return [];
    const refusal = {
      ...refusedLine(item, variant, "price_changed", item.quantity),
      wasIqd: item.priceSnapshotIqd + item.addonsSnapshotIqd,
      nowIqd: variant.priceIqd + liveAddonsIqd,
    };
    const { id, variantId } = item;
    return [{ id, variantId, livePriceIqd: variant.priceIqd, liveAddonsIqd, refusal }];
  });
  if (moved.length) throw new CartPriceMoved(cart.id, moved);
}

/**
 * Writes the live price onto the stale lines and bumps the cart's version, so his next read of
 * the cart shows what the prices moved to and his next press confirms a number he has seen.
 */
export async function correctPricesAndRefuse(
  storeId: string,
  { cartId, lines }: CartPriceMoved
): Promise<never> {
  await prisma.$transaction(async (tx) => {
    for (const line of lines)
      await tx.cartItem.updateMany({
        where: { id: line.id, cartId, storeId },
        data: { priceSnapshotIqd: line.livePriceIqd, addonsSnapshotIqd: line.liveAddonsIqd },
      });
    await tx.shoppingCart.update({
      where: { id: cartId },
      data: { version: { increment: 1 }, lastActivityAt: new Date() },
    });
  });
  throw new HttpError(
    422,
    "CART_PRICE_CHANGED",
    "تغيّر سعر منتج أو أكثر في سلتك. راجع السعر الجديد ثم أكّد الطلب.",
    { lines: lines.map((line) => line.refusal) }
  );
}

/** The total on the button he pressed, when the page sent it, is the total he is charged. */
export function assertAgreedTotal(
  agreed: unknown,
  sums: { totalIqd: number; subtotalIqd: number; discountIqd: number; deliveryFeeIqd: number }
) {
  if (agreed === undefined || agreed === null || Number(agreed) === sums.totalIqd) return;
  throw new HttpError(
    409,
    "ORDER_TOTAL_CHANGED",
    "تغيّر مجموع الطلب قبل التأكيد. راجع المجموع الجديد ثم أكّد الطلب.",
    sums
  );
}
