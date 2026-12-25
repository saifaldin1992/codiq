/**
 * What a visitor with no account does with his order's number and its phone: follow the order
 * (CD-1a), and ask the store to delete his data (ق-505). No session, no cookie needed.
 */
import type { TrackedOrder } from "@/lib/storefront-api";
import { storefrontRequest } from "@/lib/storefront-request";

const asked = (orderNumber: string, phone: string) => ({
  method: "POST",
  body: JSON.stringify({ orderNumber, phone }),
});

export const trackOrder = (slug: string, orderNumber: string, phone: string) =>
  storefrontRequest<{ order: TrackedOrder }>(
    `/api/store/${encodeURIComponent(slug)}/orders/track`,
    asked(orderNumber, phone)
  );

export const askErasure = (slug: string, orderNumber: string, phone: string) =>
  storefrontRequest<{ received: true }>(
    `/api/store/${encodeURIComponent(slug)}/privacy/erasure-requests`,
    asked(orderNumber, phone)
  );
