/**
 * Ideas study ج-3 — the home page's indicators, compared with the period before. Behind
 * `orders.view`, the home page's own permission: they are figures about orders, no cost or
 * margin among them (the goods profit keeps its own, stricter door). The late-order days are
 * read beside them and changed as a store setting (`settings.manage`).
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { lateOrderDaysSchema } from "./schema.js";
import { homeIndicators, lateOrderDays, setLateOrderDays } from "./service.js";

export function registerMerchantIndicatorRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/dashboard/indicators",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      const indicators = await homeIndicators(store.id, request.query as Record<string, unknown>);
      response.status(200).json({ storeSlug: store.slug, indicators });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/settings/late-orders",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      response
        .status(200)
        .json({ storeSlug: store.slug, lateOrders: await lateOrderDays(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/settings/late-orders",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const input = parseOrThrow(lateOrderDaysSchema, request.body ?? {});
      const lateOrders = await setLateOrderDays(store.id, input);
      response.status(200).json({ storeSlug: store.slug, lateOrders });
    })
  );
}
