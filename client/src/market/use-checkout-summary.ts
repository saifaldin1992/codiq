/**
 * The checkout summary for one store, kept with the selection it was computed for.
 *
 * Switching the address, the coupon or delivery/pick-up fires a new summary each time, and they
 * do not come back in order: an older one landing last would show another selection's total, and
 * its coupon would be the one ordered. `summary` is therefore only the answer for the CURRENT
 * selection (null while it loads); `shown` is the latest answer of any selection, for what does
 * not depend on it (the store, its lines, its payment methods) so the page does not blink.
 */
import type { DeliveryDays } from "@shared/storefront/delivery-days";
import { useCallback, useState } from "react";
import { accountCall } from "./market-shopper";
import type { CartLine } from "./market-cart";
import type { InstalmentOffer } from "./components/InstalmentChooser";
import { useLatestRequest } from "../hooks/useLatestRequest";

export type Summary = {
  storeSlug: string;
  store: {
    name: string;
    pickupEnabled: boolean;
    minOrderIqd?: number; // ق-526
    asksSecondPhone?: true;
    asksNote?: true;
    location: { latitude: number; longitude: number; addressLine: string | null } | null;
  };
  lines: CartLine[];
  ready: boolean;
  leftToMinimumIqd: number;
  digitalOnly?: boolean; // ق-318: no address asked, no fee
  subtotalIqd: number;
  // ك-5: `free` — every line is tagged «توصيل مجاني», so no fee whatever the table says.
  delivery: {
    available: boolean;
    amountIqd: number | null;
    reason: string | null;
    free?: boolean;
    leftToFreeIqd: number | null; // ق-524
    days?: DeliveryDays; // ج-7
  };
  coupon: { code: string; discountIqd: number; freeShipping: boolean } | { error: string } | null;
  discountIqd: number;
  bundleSavingIqd: number; // inside discountIqd
  /** Marketplace M8b: the market coupons he holds, and the one chosen. The platform pays them. */
  platformCoupons: {
    walletId: string;
    code: string;
    title: string;
    usable: boolean;
    reason: string | null;
    discountIqd: number;
  }[];
  platformCoupon: { walletId: string; discountIqd: number } | null;
  platformDiscountIqd: number;
  totalIqd: number;
  paymentMethods: { code: string; displayName: string; kind: string }[];
  /** Marketplace M13a: the market's online methods, when a provider is on. */
  online: { card: { id: string; name: string } | null; instalments: InstalmentOffer | null };
};

type Selection = {
  fulfilment: "delivery" | "pickup";
  addressId: string | null;
  coupon: string;
  platformCoupon: string;
};
const selectionKey = (s: Selection) =>
  [s.fulfilment, s.addressId ?? "", s.coupon, s.platformCoupon].join("|");

/** One order attempt's idempotency key: a double tap or a retry is the same order. */
export const newKey = () =>
  (crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`) + "-market-checkout";

/** The cart moved, or the gateway refused and its order is cancelled: the next tap is new. */
export const attemptIsOver = (code: string | undefined) =>
  [
    "PAYMENT_PROVIDER_UNAVAILABLE",
    "CART_PRICE_CHANGED",
    "CART_VERSION_CONFLICT",
    "IDEMPOTENCY_KEY_REUSED",
  ].includes(code ?? "");

export function useCheckoutSummary(
  slug: string,
  selection: Selection,
  onFailure: (message: string) => void
) {
  const [latest, setLatest] = useState<{ for: string; summary: Summary } | null>(null);
  const begin = useLatestRequest();
  const { fulfilment, addressId, coupon, platformCoupon } = selection;
  const current = selectionKey(selection);
  const load = useCallback(async () => {
    const asked = { fulfilment, addressId, coupon, platformCoupon };
    const params = new URLSearchParams({ fulfilment });
    if (addressId) params.set("addressId", addressId);
    if (coupon) params.set("coupon", coupon);
    if (platformCoupon) params.set("platformCoupon", platformCoupon);
    const isCurrent = begin();
    try {
      const url = `/api/market/checkout/${encodeURIComponent(slug)}?${params}`;
      const next = await accountCall<Summary>(url);
      if (isCurrent()) setLatest({ for: selectionKey(asked), summary: next });
    } catch (error) {
      if (isCurrent()) onFailure((error as Error).message);
    }
  }, [slug, fulfilment, addressId, coupon, platformCoupon, begin, onFailure]);
  return {
    summary: latest?.for === current ? latest.summary : null,
    shown: latest?.summary ?? null,
    load,
  };
}
