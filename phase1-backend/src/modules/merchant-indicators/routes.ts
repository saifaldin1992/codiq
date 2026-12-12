/**
 * Ideas study ج-3 — the home page's indicators, compared with the period before. Behind
 * `orders.view`, the home page's own permission: they are figures about orders, no cost or
 * margin among them (the goods profit keeps its own, stricter door).
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { homeIndicators } from "./service.js";

export function registerMerchantIndicatorRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/dashboard/indicators",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      const indicators = await homeIndicators(store.id, request.query as Record<string, unknown>);
      response.status(200).json({ storeSlug: store.slug, indicators });
    })
  );
}
