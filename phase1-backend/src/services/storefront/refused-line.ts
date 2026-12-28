import { optionName } from "../../../../shared/orders/option-name.js";

/** ق-221 — one refused cart line, in the words the shopper needs to fix it. */
interface RefusedCartLine {
  cartItemId: string;
  variantId: string;
  productName: string | null;
  /** null for the plain option of a product, which has no name of its own (ق-555). */
  variantName: string | null;
  requested: number;
  available: number;
  /**
   * `order_limit`: the merchant caps this product per order (Marketplace M2); `available` is the
   * cap. A capped pre-order past its cap (س-5) is `insufficient_stock` with what is left.
   */
  reason: "unavailable" | "insufficient_stock" | "order_limit" | "price_changed";
  /** `price_changed` (ق-464): what one unit was when he put it in the cart, and what it is now. */
  wasIqd?: number;
  nowIqd?: number;
}

export function refusedLine(
  item: { id: string; variantId: string; quantity: number },
  variant: { productName: string; name: string } | undefined,
  reason: RefusedCartLine["reason"],
  available: number
): RefusedCartLine {
  return {
    cartItemId: item.id,
    variantId: item.variantId,
    productName: variant?.productName ?? null,
    variantName: variant ? optionName(variant, { name: variant.productName }) : null,
    requested: item.quantity,
    available,
    reason,
  };
}
