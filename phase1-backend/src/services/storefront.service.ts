/**
 * The storefront's services — split by job into ./storefront/*.ts (review batch 2, ت-٣).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export {
  refundStorefrontRateLimit,
  REAUTH_ATTEMPT_LIMIT,
  REAUTH_WINDOW_MS,
  consumeStorefrontRateLimit,
} from "./storefront/rate-limit.js";
export { publicCategories, categoryFilterIds } from "./storefront/categories.js";
export { publicProducts, publicProduct } from "./storefront/catalog.js";
export { storeProducts } from "./storefront/store-order.js";
export {
  currentCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  mergeGuestCartIntoCustomer,
  reorderIntoCart,
} from "./storefront/cart.js";
export {
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  publicDeliveryAreas,
  deliveryQuote,
} from "./storefront/addresses.js";
export { checkoutFingerprint, priorSucceededCheckout } from "./storefront/checkout.js";
import { checkout as checkoutNow } from "./storefront/checkout.js";
import { inStoreLine } from "./storefront/checkout-queue.js";

/** Phase 23 (ق-335): one store's checkouts take turns in this process — checkout-queue.ts. */
export function checkout(...args: Parameters<typeof checkoutNow>) {
  return inStoreLine(args[0], () => checkoutNow(...args));
}
export {
  customerOrders,
  customerOrder,
  settleStorefrontReservations,
} from "./storefront/orders.js";
