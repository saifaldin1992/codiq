/**
 * Every error code the storefront's server may answer with — split from storefront-api.ts
 * (oversized) when the brand filter (ideas study ك-3) needed room there. The words for each are
 * in error-text.ts.
 */
export type ApiErrorCode =
  | "CUSTOMER_SESSION_REQUIRED"
  | "INVALID_CUSTOMER_CREDENTIALS"
  | "INVALID_CART_QUANTITY"
  | "CART_EMPTY"
  | "INVALID_ADDRESS"
  | "PAYMENT_METHOD_NOT_SUPPORTED"
  | "IDEMPOTENCY_KEY_REUSED"
  | "CART_VERSION_CONFLICT"
  | "CART_ALREADY_CHECKED_OUT"
  // 19-د: a cart line's price no longer matches the live product. The server has
  // already written the true price onto the cart, so a refresh shows the shopper
  // what he will pay and his next tap goes through.
  // ق-515: his number waits for a code; then why the code was not taken or not sent.
  | "PHONE_CODE_REQUIRED"
  | "CODE_WRONG"
  | "CODE_SPENT"
  | "CODE_EXPIRED"
  | "CODE_TOO_SOON"
  | "NUMBER_LINK_INVALID"
  | "CART_PRICE_CHANGED"
  // ق-464: a fee, a coupon or a bundle moved since the total on the button was drawn.
  | "ORDER_TOTAL_CHANGED"
  | "PRODUCT_UNAVAILABLE"
  | "INSUFFICIENT_AVAILABLE_STOCK"
  | "DELIVERY_UNAVAILABLE_FOR_GOVERNORATE"
  | "RATE_LIMITED"
  | "RESOURCE_NOT_FOUND"
  | "STORE_BOUNDARY_DENIED"
  | "INVALID_COUPON_CODE"
  | "COUPON_INVALID"
  | "COUPON_EXPIRED"
  | "COUPON_MIN_SUBTOTAL_NOT_MET"
  | "COUPON_EXHAUSTED"
  | "COUPON_CUSTOMER_LIMIT_REACHED"
  | "PRESCRIPTION_NOT_REQUIRED"
  | "PRESCRIPTION_ALREADY_SUBMITTED"
  | "INVALID_PRESCRIPTION_IMAGE"
  | "PRESCRIPTION_NOT_APPROVED"
  // CD-1a: the public tracking form rejects a missing order number or phone.
  | "INVALID_TRACKING_REQUEST"
  // PG-1: the store already accepted the order, so it is past self-cancellation.
  | "ORDER_NOT_CANCELLABLE"
  | "INVALID_CANCELLATION_REASON"
  // MD-1: the store is temporarily closed for new orders (browsing stays open).
  | "STORE_ON_VACATION"
  // ق-249: the store is closed for maintenance; a capability the platform switched off.
  | "STORE_IN_MAINTENANCE"
  | "CAPABILITY_UNAVAILABLE"
  // ق-201: buying without an account.
  | "GUEST_CHECKOUT_DISABLED"
  | "CUSTOMER_ACCOUNT_EXISTS"
  | "EMAIL_NOT_CONFIRMED" // ق-519
  | "EMAIL_TAKEN"
  | "INVALID_FULL_NAME"
  | "INVALID_PHONE"
  | "ACCOUNT_HAS_PASSWORD"
  | "INVALID_PRODUCT_SORT"
  | "INVALID_CURSOR"
  // ق-216: the shop reached its plan's monthly order ceiling. The shopper is
  // told the shop is not taking orders — never that HE should upgrade a
  // subscription he does not have.
  | "STORE_NOT_ACCEPTING_ORDERS"
  | "UNKNOWN";
