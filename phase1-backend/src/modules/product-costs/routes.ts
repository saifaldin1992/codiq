/**
 * Ideas study ج-2 — the merchant's costs and the goods profit built on them. Both are behind
 * `catalog.products.update`: whoever may set a price may see what it costs and what it earns; a
 * member who only handles orders sees neither.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { setVariantCostsSchema } from "../../http/schemas/product-costs.schema.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { profitReport, setVariantCosts, variantCosts } from "./service.js";

export function registerProductCostRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/products/:productId/costs",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const variants = await variantCosts(store.id, request.params.productId);
      response.status(200).json({ storeSlug: store.slug, variants });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/costs",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { costs } = parseOrThrow(setVariantCostsSchema, request.body ?? {});
      const variants = await setVariantCosts(store.id, request.params.productId, costs);
      response.status(200).json({ storeSlug: store.slug, variants });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/marketing/analytics/profit",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.update");
      await assertCapabilityAvailable("data.analytics", store);
      const profit = await profitReport(store.id, request.query);
      response.status(200).json({ storeSlug: store.slug, profit });
    })
  );
}
