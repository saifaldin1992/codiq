/**
 * ق-532 — the table is read by whoever sees products; the costs in it go only to whoever holds
 * `catalog.costs.manage`; prices are changed by whoever changes products.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  priceChangesSchema,
  priceTableQuerySchema,
} from "../../http/schemas/price-table.schema.js";
import { changePrices, priceTable } from "./service.js";

export function registerPriceTableRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/price-table",
    asyncRoute(async (request, response) => {
      const { store, permissions } = await requireStoreActor(request, "catalog.products.view");
      const filter = parseOrThrow(priceTableQuerySchema, request.query);
      const withCosts = permissions.has("catalog.costs.manage");
      const page = await priceTable(store.id, filter, withCosts);
      response.status(200).json({ storeSlug: store.slug, withCosts, ...page });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/catalog/prices",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { products } = parseOrThrow(priceChangesSchema, request.body ?? {});
      response.status(200).json(await changePrices(store.id, products));
    })
  );
}
