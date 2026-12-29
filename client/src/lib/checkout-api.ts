/**
 * ق-201, ق-464 — placing a store's order, as a guest or signed in. What was not chosen is left out
 * of the body (JSON drops `undefined`), so the same order sent twice reads the same to the server.
 */
import { adConsentHeader } from "./pixel-consent";
import {
  StorefrontApiError,
  storefrontRequest,
  type Customer,
  type CustomerOrder,
} from "./storefront-api";

type Terms = {
  cartVersion: number;
  paymentMethodCode: string;
  idempotencyKey: string;
  couponCode?: string;
  note?: string;
  secondPhone?: string; // ق-526
  /** ق-318: none for a cart that is all digital. */
  address?: {
    recipientName: string;
    city: string;
    governorate: string;
    phoneContact: string;
    landmark: string;
  };
  fulfilment?: "pickup"; // ق-525
  /** The total on the button he pressed: the server charges it, or shows the new one first. */
  expectedTotalIqd: number;
};
type Contact = { recipientName: string; phoneContact: string };
type Placed = { order: CustomerOrder; replayed: boolean };

/** The body goes as it came, whole: a field added to its type is sent (ق-163). */
function place<Answer>(slug: string, url: string, { idempotencyKey, ...body }: Terms) {
  return storefrontRequest<Answer>(url, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey, ...adConsentHeader(slug) },
    body: JSON.stringify(body),
  });
}

/** Signed in: to an address on file, or to the one typed here, which the order then keeps. */
export const placeOrder = (
  slug: string,
  body: Terms & { addressId?: string; contact?: Contact; loyaltyPoints?: number }
) => place<Placed>(slug, `/api/store/${encodeURIComponent(slug)}/checkout`, body);

/**
 * ق-232: a session — and `account` — come back ONLY for a row this order created. A phone with
 * history here gets the order alone: `account: null` means «track it by its number and yours».
 */
export const placeGuestOrder = (
  slug: string,
  body: Terms & { fullName: string; phone: string; email?: string }
): Promise<Placed & { account: Customer | null }> =>
  place(slug, `/api/store/${encodeURIComponent(slug)}/checkout/guest`, body);

/** ق-464: the order an earlier press placed, when a refusal names it (its answer was lost). */
export type EarlierOrder = { id: string; orderNumber: string; totalIqd: number };
export function orderPlacedBefore(error: unknown): EarlierOrder | null {
  if (!(error instanceof StorefrontApiError)) return null;
  const placed = error.details.placed as EarlierOrder | undefined;
  return typeof placed?.orderNumber === "string" ? placed : null;
}
