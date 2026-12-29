/**
 * ق-203, ق-201 — «تأكيد الطلب»: a guest's order, or a signed-in shopper's to an address on
 * file or one he has just typed (ق-464: the order itself keeps it for next time). ق-505: he
 * reviews it first, and what is missing is said before the review opens.
 */
import { t } from "@/i18n";
import { placeGuestOrder, placeOrder } from "@/lib/checkout-api";
import { guestPlacedLine, withThanks } from "@/lib/order-thanks";
import { trackPurchase } from "@/lib/storefront-pixels";
import { explainRefusal } from "./explain-refusal";
import type { OrderView } from "./sums";

type Placed = { id: string; orderNumber: string; totalIqd: number };

/** 20B-3 (D-26): Purchase fires ONLY for a fresh order; a replay must never double-count. */
function tellPixels({ cart }: OrderView, { totalIqd, orderNumber }: Placed, replayed: boolean) {
  if (replayed) return;
  const bought = new Set(cart.items.map((line) => line.productId)); // the cart it was made from
  trackPurchase(totalIqd, orderNumber, Array.from(bought));
}

function afterOrder(order: OrderView, placed: Placed, replayed: boolean) {
  const { config, method, navigate, setNotice, slug } = order;
  tellPixels(order, placed, replayed);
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
  secondPhone: order.secondPhone.trim() || undefined,
  expectedTotalIqd: order.total,
  fulfilment: order.pickup ? ("pickup" as const) : undefined,
});

/** ق-525: the name and number of a signed-in shopper who collects it; null while one is missing. */
function whoComes({ draft }: OrderView) {
  const [recipientName, phoneContact] = [draft.recipientName.trim(), draft.phoneContact.trim()];
  return recipientName && phoneContact ? { recipientName, phoneContact } : null;
}

/** What the order still needs before it can be reviewed; null when it is whole. */
function missing(order: OrderView): string | null {
  const { guestMode, guestName, guestPhone, typing } = order;
  if (guestMode && (!guestName.trim() || !guestPhone.trim())) return t("checkout.needsBuyer");
  if (order.pickup && !guestMode && !whoComes(order)) return t("checkout.needsBuyer");
  if (order.goesNowhere) return null;
  if (typing && !order.addressComplete) return t("checkout.needsAddress");
  if (typing) return null;
  if (!order.selectedAddressId) return t("checkout.needsChoice");
  return order.delivery ? null : (order.deliveryError ?? t("checkout.feeOnItsWay"));
}

async function placeAsGuest(order: OrderView) {
  const { slug, guestName, guestPhone, guestEmail } = order;
  const result = await placeGuestOrder(slug, {
    ...terms(order),
    fullName: guestName.trim(),
    phone: guestPhone.trim(),
    email: guestEmail.trim() || undefined,
    address: order.goesNowhere ? undefined : order.address,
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
  tellPixels(order, result.order, result.replayed);
  const placed = guestPlacedLine(result.order.orderNumber);
  order.setNotice(result.replayed ? placed : withThanks(placed, order.config?.orderThanks));
  order.navigate(`/store/${slug}/track?order=${encodeURIComponent(result.order.orderNumber)}`);
}

/** Where a signed-in shopper's order goes: nowhere, the address he typed, or the one he chose. */
function destination(order: OrderView) {
  if (order.digitalOnly) return {};
  if (order.pickup) return { contact: whoComes(order) ?? undefined };
  if (order.typing) return { address: order.address };
  return { addressId: order.selectedAddressId ?? undefined };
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

/** Clears what the last press said; true when the order may be reviewed. */
export function readyToReview(order: OrderView) {
  const why = missing(order);
  order.setPriceMoved(false);
  order.setAccountExists(false);
  order.setPageError(why);
  return why === null;
}

export async function submitOrder(order: OrderView) {
  if (order.submitting) return;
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
