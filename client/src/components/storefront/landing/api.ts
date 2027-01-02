/**
 * Ideas study م-1 — the guest's order from an ad landing page. The answer has the guest
 * checkout's shape (ق-201, ق-232): `account` only for a customer row this order created.
 */
import { adConsentHeader } from "@/lib/pixel-consent";
import {
  storefrontRequest,
  type Customer,
  type CustomerOrder,
  type ProductDetail,
} from "@/lib/storefront-api";

/** The product as the page reads it, with the template's verdict for it. */
export type LandingProduct = ProductDetail & { landing?: boolean };

export type LandingForm = {
  fullName: string;
  phone: string;
  governorate: string;
  city: string;
  landmark: string;
  note: string;
  secondPhone: string;
};

export function placeLandingOrder(
  slug: string,
  body: LandingForm & { variantId: string; quantity: number; expectedTotalIqd: number },
  idempotencyKey: string
) {
  return storefrontRequest<{
    order: CustomerOrder;
    replayed: boolean;
    account: Customer | null;
  }>(`/api/store/${encodeURIComponent(slug)}/checkout/landing`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey, ...adConsentHeader(slug) },
    body: JSON.stringify({
      ...body,
      note: body.note.trim() || undefined,
      secondPhone: body.secondPhone.trim() || undefined,
    }),
  });
}
