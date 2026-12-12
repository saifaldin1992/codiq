/**
 * Ideas study ع-2 — the numbers on the orders list's status tabs. Behind `orders.view`, the
 * list's own permission. Its own path (not under /orders/) so it can never be read as an order id.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { orderStatusCounts } from "./service.js";

export function registerOrderBoardRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/order-status-counts",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "orders.view");
      const board = await orderStatusCounts(store.id, request.query as Record<string, unknown>);
      response.status(200).json({ storeSlug: store.slug, ...board });
    })
  );
}
