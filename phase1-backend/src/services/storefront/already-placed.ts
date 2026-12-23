import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";

type PlacedOrder = { id: string; orderNumber: string; totalIqd: number };
const naming = ({ id, orderNumber, totalIqd }: PlacedOrder) => ({
  placed: { id, orderNumber, totalIqd },
});

/**
 * The same key with other data. When the first try was placed — its answer was lost on the way
 * and he then changed the form — the refusal names that order (ق-464), so the page says so
 * instead of placing a second one or showing the first as if it held the change.
 */
export function alreadyPlaced(order: PlacedOrder | null = null) {
  if (!order)
    return new HttpError(
      409,
      "IDEMPOTENCY_KEY_REUSED",
      "تغيّرت بيانات الطلب أثناء إرساله. راجعها ثم أكّد الطلب مرة ثانية."
    );
  return new HttpError(
    409,
    "IDEMPOTENCY_KEY_REUSED",
    `طلبك الأول وصل للمتجر برقم ${order.orderNumber} قبل هذا التعديل.`,
    naming(order)
  );
}

/**
 * The cart he is ordering is an order already: placed from another window, or by a first press
 * whose answer was lost before he corrected his number. `owner` is the cart's own proof of him.
 */
export async function cartAlreadyOrdered(
  tx: Prisma.TransactionClient,
  owner: Prisma.ShoppingCartWhereInput
) {
  const cart = await tx.shoppingCart.findFirst({
    where: { ...owner, status: "converted", expiresAt: undefined },
    orderBy: { updatedAt: "desc" },
    select: { convertedOrder: { select: { id: true, orderNumber: true, totalIqd: true } } },
  });
  const order = cart?.convertedOrder;
  return new HttpError(
    409,
    "CART_ALREADY_CHECKED_OUT",
    order ? `هذه السلة طُلبت من قبل برقم ${order.orderNumber}.` : "لا توجد سلة جاهزة لإتمام الطلب.",
    order ? naming(order) : undefined
  );
}
