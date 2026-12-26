/**
 * Ideas study K-7 — one product's performance. Behind `catalog.products.update`, and
 * the profit in it only with the costs' own permission (ق-532).
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute } from "../../http/shared.js";
import { productInsights } from "./service.js";

export function registerProductInsightRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId/insights",
    asyncRoute(async (request, response) => {
      const { store, permissions } = await requireStoreActor(request, "catalog.products.update");
      const insights = await productInsights(
        store.id,
        request.params.productId,
        permissions.has("catalog.costs.manage")
      );
      response.status(200).json({ storeSlug: store.slug, insights });
    })
  );
}
