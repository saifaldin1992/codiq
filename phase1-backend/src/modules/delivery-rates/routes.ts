/**
 * Ideas study ع-5 — one delivery price for every governorate at once — and ق-476, the merchant's
 * yes to the prices his store started with. The per-row routes stay in `http/routes/orders.ts`;
 * no path here has a governorate segment, so they never compete with them for a match.
 */
import type { Express } from "express";
import { freeDeliveryFrom, setFreeDeliveryFrom } from "../../services/free-delivery.service.js";
import { pickupSettings, savePickup } from "../../services/storefront/pickup.js";
import { orderTerms, saveOrderTerms } from "../../services/storefront/order-terms.js";
import { freeDeliverySchema, orderTermsSchema, pickupSchema } from "./schema.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { applyDeliveryRateToAllSchema } from "../../http/schemas/orders.schema.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import {
  acceptSuggestedRates,
  applyDeliveryRateToAll,
} from "../../services/delivery-rates.service.js";

export function registerDeliveryRateRoutes(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/delivery-rates",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      const { amountIqd } = parseOrThrow(applyDeliveryRateToAllSchema, request.body ?? {});
      const rates = await applyDeliveryRateToAll(store.id, amountIqd);
      response.status(200).json({ storeSlug: store.slug, rates });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/delivery-rates/accept",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      const rates = await acceptSuggestedRates(store.id);
      response.status(200).json({ storeSlug: store.slug, rates });
    })
  );
  // ق-524: «توصيل مجاني فوق مبلغ», beside the fees it waives.
  app.get(
    "/merchant/stores/:storeSlug/free-delivery",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      response.status(200).json({ fromIqd: await freeDeliveryFrom(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/free-delivery",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      const { fromIqd } = parseOrThrow(freeDeliverySchema, request.body ?? {});
      response.status(200).json({ fromIqd: await setFreeDeliveryFrom(store.id, fromIqd) });
    })
  );
  registerPickupRoutes(app);
  registerOrderTermsRoutes(app);
}

/** ق-526: «شروط الطلب» — the least an order comes to, and the boxes the shopper is shown. */
function registerOrderTermsRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/order-terms",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      response.status(200).json({ terms: await orderTerms(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/order-terms",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      const terms = parseOrThrow(orderTermsSchema, request.body ?? {});
      response.status(200).json({ terms: await saveOrderTerms(store.id, terms) });
    })
  );
}

/** ق-525: «استلام من المتجر» — whether he offers it, and where the shop is. */
function registerPickupRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/pickup",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      response.status(200).json({ pickup: await pickupSettings(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/pickup",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await assertCapabilityAvailable("delivery.rates", store);
      const place = parseOrThrow(pickupSchema, request.body ?? {});
      const addressLine = place.addressLine || null;
      const pickup = await savePickup(store.id, { ...place, addressLine });
      response.status(200).json({ pickup });
    })
  );
}
