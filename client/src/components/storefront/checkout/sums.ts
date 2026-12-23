/** ق-203 — what the checkout's numbers add up to: the total the server will compute. */
import * as extras from "@/components/storefront/checkout-extras";
import type { DeliveryQuote, Cart } from "@/lib/storefront-api";
import { freeLine, shipsFree } from "@shared/storefront/free-delivery";
import type { Checkout } from "./use-checkout";

export function orderView(page: Checkout, cart: Cart) {
  const { appliedCoupon, areas, bundleSaving, customer, delivery, draft, guestMode } = page;
  const { guestName, guestPhone, loyaltyDiscountIqd, selectedAddressId, showAddressForm } = page;
  const subtotal = cart.items.reduce((sum, item) => sum + item.quantity * item.priceSnapshotIqd, 0);
  const couponOff = appliedCoupon?.discountIqd ?? 0;
  const discount = couponOff + bundleSaving.totalIqd;
  // ق-201: a guest's fee comes off the public area list (he has no saved address to quote).
  const guestArea = guestMode
    ? (areas.find((area) => area.key === draft.governorate) ?? null)
    : null;
  const digitalOnly = extras.cartIsDigital(cart); // ق-318: nothing to deliver, no fee
  const knownDelivery: DeliveryQuote | null = digitalOnly
    ? { governorate: "", amountIqd: 0 }
    : guestMode
      ? guestArea
        ? { governorate: guestArea.name, amountIqd: guestArea.amountIqd, days: guestArea.days }
        : null
      : delivery;
  // ك-5: a cart of «توصيل مجاني» products alone ships free, by the checkout's own rule.
  const freeFee = appliedCoupon?.freeShipping || shipsFree(cart.items.map(freeLine));
  const effectiveDeliveryFee = freeFee ? 0 : (knownDelivery?.amountIqd ?? 0);
  // CD-5: the SAME total the server computes — it caps the redemption at what is left for goods.
  const payableForGoods = Math.max(0, subtotal - discount);
  const loyaltyDiscount = customer ? Math.min(loyaltyDiscountIqd, payableForGoods) : 0;
  const total = subtotal - discount - loyaltyDiscount + effectiveDeliveryFee;
  const addressComplete =
    digitalOnly ||
    Boolean(
      draft.recipientName.trim() &&
      draft.fullAddress.trim() &&
      draft.city.trim() &&
      draft.governorate.trim() &&
      draft.phoneContact.trim()
    );
  const canSubmit = guestMode
    ? Boolean(guestName.trim() && guestPhone.trim() && addressComplete && knownDelivery)
    : showAddressForm || digitalOnly
      ? true
      : Boolean(selectedAddressId && delivery);
  const fee = { digitalOnly, knownDelivery, freeFee };
  const sums = { subtotal, couponOff, payableForGoods, loyaltyDiscount, total };
  return { ...page, cart, ...fee, ...sums, addressComplete, canSubmit };
}

/** The page once there is a cart to order. */
export type OrderView = ReturnType<typeof orderView>;
