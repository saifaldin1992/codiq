/** ق-464 — an order that was not placed: what the page says, and what it reads again. */
import { NEEDS_CODE } from "@/components/phone-code";
import { newAttemptKey, REFRESH_AND_RETRY } from "@/components/storefront/checkout-extras";
import { sumsIn } from "@/components/storefront/use-server-total";
import { t } from "@/i18n";
import { orderPlacedBefore, type EarlierOrder } from "@/lib/checkout-api";
import { iqd } from "@/lib/locale";
import { errorMessage, refusedLines, StorefrontApiError } from "@/lib/storefront-api";
import type { OrderView } from "./sums";

export async function explainRefusal(order: OrderView, error: unknown) {
  const api = error instanceof StorefrontApiError ? error : null;
  const code = api?.code ?? null;
  // ق-515: nothing is wrong — his number is confirmed first, then the same press goes again.
  order.setCodeAsked(code === NEEDS_CODE);
  if (code === NEEDS_CODE) return;
  const earlier = orderPlacedBefore(error);
  if (earlier) return showEarlierOrder(order, earlier);
  // The answer was lost, not refused: the same key goes again, so it is one order either way.
  if (api?.status === 0) return order.setPageError(t("checkout.noAnswer"));
  // 19-د: the server wrote the live cart (prices included); refresh and retry under a new key.
  if (code && REFRESH_AND_RETRY.includes(code)) {
    await order.refreshCart().catch(() => undefined);
    order.setIdempotencyKey(newAttemptKey());
  }
  // The transaction refused the coupon: drop the preview; he retries under a new key.
  if (code?.startsWith("COUPON")) {
    order.setAppliedCoupon(null);
    order.setCouponError(errorMessage(error));
    order.setIdempotencyKey(newAttemptKey());
  }
  // ق-201: his phone is somebody's account — his own, most likely. Offer the door.
  if (code === "CUSTOMER_ACCOUNT_EXISTS") order.setAccountExists(true);
  // ق-221: the server names every line it refused; the shopper sees which.
  order.setRefused(refusedLines(error));
  order.setPriceMoved(code === "CART_PRICE_CHANGED" || code === "ORDER_TOTAL_CHANGED");
  const now = sumsIn(error);
  if (!now) {
    order.setPageError(error instanceof Error && !code ? error.message : errorMessage(error));
    return;
  }
  // A fee, a coupon or a bundle moved: read them again, and agree to the server's number.
  order.tellTotal(order.orderSign, now);
  order.loadAreas();
  order.recheckCoupon();
  order.readSavingAgain();
  if (!order.typing) void order.loadDelivery(order.selectedAddressId);
  order.setPageError(t("checkout.price.total", { was: iqd(order.total), now: iqd(now.totalIqd) }));
}

/** The first press was placed and its answer was lost; he then changed something. */
async function showEarlierOrder(order: OrderView, placed: EarlierOrder) {
  const { customer, navigate, setNotice, slug } = order;
  await order.refreshCart().catch(() => undefined);
  setNotice(t("checkout.placedBefore", { number: placed.orderNumber }));
  navigate(
    customer
      ? `/store/${slug}/account/orders/${placed.id}`
      : `/store/${slug}/track?order=${encodeURIComponent(placed.orderNumber)}`
  );
}
