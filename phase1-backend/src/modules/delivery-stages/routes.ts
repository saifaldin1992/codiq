/**
 * Ideas study ع-1 — which delivery stages the store uses. Reading rides `orders.view` (the order
 * page and the list filter need the labels); choosing is a store setting (`settings.manage`).
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { hiddenDeliveryStagesSchema } from "../../http/schemas/delivery-stages.schema.js";
import { deliveryStageChoice, setHiddenDeliveryStages } from "./service.js";

export function registerDeliveryStageRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/settings/delivery-stages",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      response
        .status(200)
        .json({ storeSlug: store.slug, ...(await deliveryStageChoice(store.id)) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/settings/delivery-stages",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const { hidden } = parseOrThrow(hiddenDeliveryStagesSchema, request.body ?? {});
      response
        .status(200)
        .json({ storeSlug: store.slug, ...(await setHiddenDeliveryStages(store.id, hidden)) });
    })
  );
}
