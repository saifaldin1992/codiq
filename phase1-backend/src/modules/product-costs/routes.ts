/**
 * Ideas study ج-2 — the merchant's costs and the goods profit built on them. Both are behind
 * `catalog.costs.manage` (ق-532), off for every employee until the merchant turns it on.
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
      const { store } = await requireStoreActor(request, "catalog.costs.manage");
      const variants = await variantCosts(store.id, request.params.productId);
      response.status(200).json({ storeSlug: store.slug, variants });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/costs",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.costs.manage");
      const { costs } = parseOrThrow(setVariantCostsSchema, request.body ?? {});
      const variants = await setVariantCosts(store.id, request.params.productId, costs);
      response.status(200).json({ storeSlug: store.slug, variants });
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/marketing/analytics/profit",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.costs.manage");
      await assertCapabilityAvailable("data.analytics", store);
      const profit = await profitReport(store.id, request.query);
      response.status(200).json({ storeSlug: store.slug, profit });
    })
  );
}
