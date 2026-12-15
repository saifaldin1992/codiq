/**
 * Ideas study ج-10 — the store's couriers. Reading rides `orders.view` (handover and the cash
 * statement need the list); changing it is a store setting (`settings.manage`).
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  courierParamsSchema,
  storeCourierSchema,
} from "../../http/schemas/store-couriers.schema.js";
import {
  createStoreCourier,
  deleteStoreCourier,
  listStoreCouriers,
  updateStoreCourier,
} from "./service.js";

export function registerStoreCourierRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/settings/couriers",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      response
        .status(200)
        .json({ storeSlug: store.slug, couriers: await listStoreCouriers(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/settings/couriers",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const input = parseOrThrow(storeCourierSchema, request.body ?? {});
      response.status(201).json({ courier: await createStoreCourier(store.id, input) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/settings/couriers/:courierId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const { courierId } = parseOrThrow(courierParamsSchema, request.params);
      const input = parseOrThrow(storeCourierSchema, request.body ?? {});
      response.status(200).json({ courier: await updateStoreCourier(store.id, courierId, input) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/settings/couriers/:courierId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const { courierId } = parseOrThrow(courierParamsSchema, request.params);
      await deleteStoreCourier(store.id, courierId);
      response.status(204).end();
    })
  );
}
