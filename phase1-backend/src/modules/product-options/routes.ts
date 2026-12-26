/**
 * ق-530 — a product's sizes and colours are part of the product, so they ride
 * `catalog.products.update`; without `catalog.products.delete` nothing is deleted, only hidden.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  productOptionsParamsSchema,
  productOptionsSchema,
} from "../../http/schemas/product-options.schema.js";
import { setProductOptions } from "./service.js";

export function registerProductOptionRoutes(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/options",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, permissions } = await requireStoreActor(request, "catalog.products.update");
      const { productId } = parseOrThrow(productOptionsParamsSchema, request.params);
      const { combinations } = parseOrThrow(productOptionsSchema, request.body ?? {});
      const mayDelete = permissions.has("catalog.products.delete");
      response
        .status(200)
        .json(await setProductOptions(store.id, productId, combinations, mayDelete));
    })
  );
}
