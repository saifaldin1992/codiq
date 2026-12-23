/**
 * Ideas study ع-5 — one delivery price for every governorate at once — and ق-476, the merchant's
 * yes to the prices his store started with. The per-row routes stay in `http/routes/orders.ts`;
 * neither path here has a governorate segment, so they never compete with them for a match.
 */
import type { Express } from "express";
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
}
