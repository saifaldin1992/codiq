/**
 * ق-203, ق-201 — «تأكيد الطلب»: a guest's order, a new address kept before the order, or an order
 * to a saved address; and what the page does with a refusal.
 */
import type { FormEvent } from "react";
import * as extras from "@/components/storefront/checkout-extras";
import { guestPlacedLine, withThanks } from "@/lib/order-thanks";
import {
  errorMessage,
  refusedLines,
  StorefrontApiError,
  storefrontApi,
} from "@/lib/storefront-api";
import { trackPurchase } from "@/lib/storefront-pixels";
import type { OrderView } from "./sums";

const { newAttemptKey, REFRESH_AND_RETRY } = extras;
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
  setNotice(
    replayed
      ? "تم استعادة نتيجة طلب سابق؛ لم يُنشأ طلب إضافي."
      : withThanks(words, config?.orderThanks) // ج-9: the merchant's words, never on a replay
  );
  navigate(`/store/${slug}/account/orders/${placed.id}`);
}

const typedAddress = ({ draft }: OrderView) => ({
  recipientName: draft.recipientName.trim(),
  fullAddress: draft.fullAddress.trim(),
  city: draft.city.trim(),
  governorate: draft.governorate.trim(),
  phoneContact: draft.phoneContact.trim(),
});

async function placeAsGuest(order: OrderView) {
  const { slug, guestName, guestPhone, guestEmail, addressComplete, digitalOnly } = order;
  if (!guestName.trim() || !guestPhone.trim()) throw new Error("اكتب اسمك ورقم هاتفك.");
  if (!addressComplete) throw new Error("أكمل جميع حقول عنوان التسليم.");
  const result = await storefrontApi.guestCheckout(slug, {
    cartVersion: order.cart.version,
    fullName: guestName.trim(),
    phone: guestPhone.trim(),
    email: guestEmail.trim() || undefined,
    address: digitalOnly ? undefined : typedAddress(order),
    paymentMethodCode: order.paymentMethodCode,
    idempotencyKey: order.idempotencyKey,
    couponCode: order.appliedCoupon?.code,
    note: order.note.trim() || undefined,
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

/** «عنوان جديد»: kept and priced first; the shopper then confirms the order he now sees. */
async function keepAddress(order: OrderView) {
  if (!order.addressComplete) throw new Error("أكمل جميع حقول عنوان التسليم.");
  const created = await storefrontApi.addAddress(order.slug, {
    ...order.draft,
    ...typedAddress(order),
    isDefault: order.addresses.length === 0,
  });
  order.setAddresses((current) => [created.address, ...current]);
  order.setSelectedAddressId(created.address.id);
  order.setShowAddressForm(false);
  await order.loadDelivery(created.address.id);
  order.setNotice("تم حفظ العنوان وحساب رسوم التوصيل. راجع الملخص ثم أكّد الطلب.");
}

async function placeToSaved(order: OrderView) {
  const { digitalOnly, loyaltyPoints, selectedAddressId } = order;
  const nowhere = "اختر عنوان تسليم أو أضف عنواناً جديداً.";
  if (!selectedAddressId && !digitalOnly) throw new Error(nowhere);
  if (!order.delivery && !digitalOnly)
    throw new Error(order.deliveryError ?? "جارٍ حساب رسوم التوصيل للعنوان المختار.");
  const result = await storefrontApi.checkout(order.slug, {
    cartVersion: order.cart.version,
    addressId: digitalOnly ? undefined : (selectedAddressId ?? undefined),
    paymentMethodCode: order.paymentMethodCode,
    idempotencyKey: order.idempotencyKey,
    couponCode: order.appliedCoupon?.code,
    note: order.note.trim() || undefined,
    ...(loyaltyPoints > 0 ? { loyaltyPoints } : {}),
  });
  await order.refreshCart();
  afterOrder(order, result.order, result.replayed);
}

async function explainRefusal(order: OrderView, error: unknown) {
  const code = error instanceof StorefrontApiError ? error.code : null;
  // 19-د: the server wrote the live cart (prices included); refresh and retry under a new
  // key. A key the server already answered (lost reply, then an edit) needs the same.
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
  order.setPageError(error instanceof Error && !code ? error.message : errorMessage(error));
}

export async function submitOrder(order: OrderView, event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if (order.submitting) return;
  order.setPageError(null);
  order.setAccountExists(false);
  order.setSubmitting(true);
  try {
    if (order.guestMode) await placeAsGuest(order);
    else if (order.showAddressForm && !order.digitalOnly) await keepAddress(order);
    else await placeToSaved(order);
  } catch (error) {
    await explainRefusal(order, error);
  } finally {
    order.setSubmitting(false);
  }
}
