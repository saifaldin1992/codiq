/**
 * ق-203, ق-201 — «تأكيد الطلب»: a guest's order, or a signed-in shopper's to an address on
 * file or one he has just typed (ق-464: the order itself keeps it for next time).
 */
import type { FormEvent } from "react";
import { t } from "@/i18n";
import { placeGuestOrder, placeOrder } from "@/lib/checkout-api";
import { guestPlacedLine, withThanks } from "@/lib/order-thanks";
import { trackPurchase } from "@/lib/storefront-pixels";
import { explainRefusal } from "./explain-refusal";
import type { OrderView } from "./sums";

type Placed = { id: string; orderNumber: string; totalIqd: number };

function afterOrder(
  { config, method, navigate, setNotice, slug }: OrderView,
  placed: Placed,
  replayed: boolean
) {
  // 20B-3 (D-26): Purchase fires ONLY for a fresh order; a replay must never double-count.
  if (!replayed) trackPurchase(placed.totalIqd, placed.orderNumber);
  const words =
    method.kind === "manual_transfer"
      ? `تم إنشاء الطلب. حوّل المبلغ إلى ${method.displayName} وسيؤكد المتجر استلامه.`
      : "تم إنشاء الطلب بنجاح. الدفع عند الاستلام.";
  // ج-9: the merchant's words, never on a replay
  setNotice(replayed ? t("checkout.replayed") : withThanks(words, config?.orderThanks));
  navigate(`/store/${slug}/account/orders/${placed.id}`);
}

/** What every order carries, whoever places it — the total he pressed on included (ق-464). */
const terms = (order: OrderView) => ({
  cartVersion: order.cart.version,
  paymentMethodCode: order.paymentMethodCode,
  idempotencyKey: order.idempotencyKey,
  couponCode: order.appliedCoupon?.code,
  note: order.note.trim() || undefined,
  expectedTotalIqd: order.total,
});

async function placeAsGuest(order: OrderView) {
  const { slug, guestName, guestPhone, guestEmail } = order;
  if (!guestName.trim() || !guestPhone.trim()) throw new Error(t("checkout.needsBuyer"));
  if (!order.addressComplete) throw new Error(t("checkout.needsAddress"));
  const result = await placeGuestOrder(slug, {
    ...terms(order),
    fullName: guestName.trim(),
    phone: guestPhone.trim(),
    email: guestEmail.trim() || undefined,
    address: order.digitalOnly ? undefined : order.address,
  });
  await order.refreshCart().catch(() => undefined);
  if (result.account) {
    // A row this checkout created: the server issued a session for it.
    order.setCustomer(result.account);
    afterOrder(order, result.order, result.replayed);
    return;
  }
  // ق-232: his number already has orders here, and a number proves nothing about who typed
  // it — so no session; the confirmation is the tracking page, prefilled with this order.
  if (!result.replayed) trackPurchase(result.order.totalIqd, result.order.orderNumber);
  const placed = guestPlacedLine(result.order.orderNumber);
  order.setNotice(result.replayed ? placed : withThanks(placed, order.config?.orderThanks));
  order.navigate(`/store/${slug}/track?order=${encodeURIComponent(result.order.orderNumber)}`);
}

/** Where a signed-in shopper's order goes: nowhere, the address he typed, or the one he chose. */
function destination(order: OrderView) {
  if (order.digitalOnly) return {};
  if (order.typing) {
    if (!order.addressComplete) throw new Error(t("checkout.needsAddress"));
    return { address: order.address };
  }
  if (!order.selectedAddressId) throw new Error(t("checkout.needsChoice"));
  if (!order.delivery) throw new Error(order.deliveryError ?? t("checkout.feeOnItsWay"));
  return { addressId: order.selectedAddressId };
}

async function placeSignedIn(order: OrderView) {
  const { loyaltyPoints } = order;
  const result = await placeOrder(order.slug, {
    ...terms(order),
    ...destination(order),
    ...(loyaltyPoints > 0 ? { loyaltyPoints } : {}),
  });
  // The order stands whatever the cart's reading says.
  await order.refreshCart().catch(() => undefined);
  afterOrder(order, result.order, result.replayed);
}

export async function submitOrder(order: OrderView, event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if (order.submitting) return;
  order.setPageError(null);
  order.setPriceMoved(false);
  order.setAccountExists(false);
  order.setSubmitting(true);
  try {
    if (order.guestMode) await placeAsGuest(order);
    else await placeSignedIn(order);
  } catch (error) {
    await explainRefusal(order, error);
  } finally {
    order.setSubmitting(false);
  }
}
