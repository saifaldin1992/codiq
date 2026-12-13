/**
 * Ideas study ك-4 — a product's scheduled sale is a change to its price, so it rides
 * `catalog.products.update`, the code that edits the price itself.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  productSaleParamsSchema,
  productSaleSchema,
} from "../../http/schemas/product-sale.schema.js";
import { clearProductSale, setProductSale } from "./service.js";

export function registerProductSaleRoutes(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/sale",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { productId } = parseOrThrow(productSaleParamsSchema, request.params);
      const sale = parseOrThrow(productSaleSchema, request.body ?? {});
      response.status(200).json({ product: await setProductSale(store.id, productId, sale) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/products/:productId/sale",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { productId } = parseOrThrow(productSaleParamsSchema, request.params);
      response.status(200).json({ product: await clearProductSale(store.id, productId) });
    })
  );
}
