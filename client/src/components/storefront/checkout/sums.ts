/** ق-203 — what the checkout's numbers add up to: the total the server will compute. */
import * as extras from "@/components/storefront/checkout-extras";
import type { DeliveryQuote, Cart } from "@/lib/storefront-api";
import { governorateLabel } from "@shared/geo/governorates";
import { deliversFree, freeLine, leftToFree } from "@shared/storefront/free-delivery";
import { leftToMinimum } from "@shared/storefront/minimum-order";
import type { Checkout } from "./use-checkout";

/** The address typed on the page; a guest receives his own order until he names someone else. */
function typedAddress({ draft, guestMode, otherRecipient, guestName, guestPhone }: Checkout) {
  const himself = guestMode && !otherRecipient;
  return {
    recipientName: (himself ? guestName : draft.recipientName).trim(),
    fullAddress: draft.fullAddress.trim(),
    city: draft.city.trim(),
    governorate: draft.governorate.trim(),
    phoneContact: (himself ? guestPhone : draft.phoneContact).trim(),
    landmark: draft.landmark.trim(),
  };
}

/** The fee: none for a digital cart, off the public list for a typed address, else the quote. */
function deliveryTo({ areas, draft, delivery }: Checkout, typing: boolean): DeliveryQuote | null {
  if (!typing)
    return delivery && { ...delivery, governorate: governorateLabel(delivery.governorate) };
  const area = areas.find((entry) => entry.key === draft.governorate);
  return area ? { governorate: area.name, amountIqd: area.amountIqd, days: area.days } : null;
}

export function orderView(page: Checkout, cart: Cart) {
  const { appliedCoupon, bundleSaving, customer, draft, guestMode, toldFor } = page;
  const { loyaltyDiscountIqd, loyaltyPoints, selectedAddressId, showAddressForm } = page;
  const subtotal = cart.items.reduce((sum, item) => sum + item.quantity * item.priceSnapshotIqd, 0);
  const couponOff = appliedCoupon?.discountIqd ?? 0;
  const discount = couponOff + bundleSaving.totalIqd;
  const digitalOnly = extras.cartIsDigital(cart); // ق-318: nothing to deliver, no fee
  // ق-464: a typed address is priced off the store's own list, a guest's and a signed-in
  // shopper's alike — so «عنوان جديد» is one press, not «save», «read» and «confirm».
  const pickup = page.wantsPickup && !digitalOnly && Boolean(page.config?.pickup); // ق-525
  const goesNowhere = digitalOnly || pickup;
  const typing = !pickup && (guestMode || showAddressForm);
  const knownDelivery = goesNowhere ? { governorate: "", amountIqd: 0 } : deliveryTo(page, typing);
  // CD-5: the SAME total the server computes — it caps the redemption at what is left for goods.
  const payableForGoods = Math.max(0, subtotal - discount);
  // ك-5, ق-524: delivered free, by the checkout's own rule.
  const from = page.config?.freeDeliveryFromIqd;
  const freeGoods = deliversFree(cart.items.map(freeLine), payableForGoods, from);
  const freeFee = appliedCoupon?.freeShipping || freeGoods;
  const left = goesNowhere || freeFee ? null : leftToFree(payableForGoods, from);
  const loyaltyDiscount = customer ? Math.min(loyaltyDiscountIqd, payableForGoods) : 0;
  const place = pickup ? "pickup" : typing ? draft.governorate : selectedAddressId;
  const orderSign = [cart.version, appliedCoupon?.code, place, loyaltyPoints].join("|");
  const told = toldFor(orderSign);
  const fee = told?.deliveryFeeIqd ?? (freeFee ? 0 : knownDelivery?.amountIqd);
  const total = told?.totalIqd ?? subtotal - discount - loyaltyDiscount + (fee ?? 0);
  const address = typedAddress(page);
  const { landmark: _optional, ...needed } = address;
  const addressComplete = goesNowhere || Object.values(needed).every(Boolean);
  // While he types, the button stays live and the browser points at the first empty field.
  const below = leftToMinimum(payableForGoods, page.config?.minOrderIqd); // ق-526
  const whereKnown = typing || goesNowhere || Boolean(selectedAddressId && page.delivery);
  const canSubmit = whereKnown && !below;
  const delivers = { digitalOnly, pickup, goesNowhere, knownDelivery, fee, typing, left, below };
  const sums = { subtotal, couponOff, payableForGoods, loyaltyDiscount, total, orderSign };
  return { ...page, cart, ...delivers, ...sums, address, addressComplete, canSubmit };
}

/** The page once there is a cart to order. */
export type OrderView = ReturnType<typeof orderView>;
