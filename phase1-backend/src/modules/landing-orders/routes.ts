/**
 * Ideas study م-1 — a guest orders from an ad landing page. The same door as the guest
 * checkout (ق-201): his phone becomes a shadow customer row, a session only for a row this
 * request created (ق-232), and the same rate ceiling (ق-196). Only the cart differs — see
 * `service.ts`.
 */
import type { Express } from "express";
import { createTypedSession } from "../../auth/identity.js";
import { asGuest, guestAnswer } from "../../services/guest-checkout.service.js";
import { mergeGuestCartIntoCustomer } from "../../services/storefront.service.js";
import {
  asyncRoute,
  clearGuestCartCookie,
  guestCartToken,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
  setCustomerSession,
} from "../../http/shared.js";
import { orderingPress } from "../../http/phone-gate.js";
import { tellMetaOfPurchase } from "../meta-purchases/consent.js";
import { limitOrders, phoneKey } from "../../http/customer-limits.js";
import { parseOrThrow } from "../../http/validate.js";
import { landingOrderSchema } from "./schema.js";
import { landingVariant, placeLandingOrder } from "./service.js";

export function registerLandingOrderRoutes(app: Express) {
  app.post(
    "/store/:storeSlug/checkout/landing",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await limitOrders(request, "checkout", `guest:${phoneKey(request.body?.phone)}`);
      const input = parseOrThrow(landingOrderSchema, request.body ?? {});
      // The product first: a product the template is off for creates no customer row.
      const variant = await landingVariant(store.id, input.variantId);
      const placed = await asGuest(store.id, input, async (customer, orderer) => {
        const press = await orderingPress(request, store, customer, orderer);
        const order = { ...input, ...press };
        return placeLandingOrder(store.id, customer, variant, order);
      });
      const { customer, created, result } = placed;
      await tellMetaOfPurchase(request, store.id, result.order);
      const accessToken = created ? await createTypedSession("customer", customer.id) : null;
      // A new row came with a session, and a session's cart is the row's: what he browsed as a
      // guest moves there, so it is still in his cart after the order — and still not in it.
      if (accessToken) {
        setCustomerSession(response, store.slug, accessToken);
        await mergeGuestCartIntoCustomer(store.id, customer.id, guestCartToken(request));
        clearGuestCartCookie(response, store.slug);
      }
      response.status(result.replayed ? 200 : 201).json(guestAnswer(placed, accessToken));
    })
  );
}
