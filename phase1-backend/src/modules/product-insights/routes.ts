/**
 * Ideas study K-7 — one product's performance. Behind `catalog.products.update`, the same door as
 * the costs (ج-2): the page shows the goods profit, and the profit is private.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { productInsights } from "./service.js";

export function registerProductInsightRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId/insights",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const insights = await productInsights(store.id, request.params.productId);
      response.status(200).json({ storeSlug: store.slug, insights });
    })
  );
}
