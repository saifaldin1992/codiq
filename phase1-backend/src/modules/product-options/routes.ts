/**
 * ق-530 — a product's sizes and colours are part of the product, so they ride
 * `catalog.products.update`; without `catalog.products.delete` nothing is deleted, only hidden.
 * ق-531: the saved lists are read by whoever sees products and kept by whoever changes them.
 */
import type { Express } from "express";
import { assertMayStock, requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  optionListParamsSchema,
  optionListSchema,
  productOptionsParamsSchema,
  productOptionsSchema,
} from "../../http/schemas/product-options.schema.js";
import { deleteOptionList, listOptionLists, saveOptionList } from "./lists.js";
import { setProductOptions } from "./service.js";

export function registerProductOptionRoutes(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/options",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, permissions } = await requireStoreActor(request, "catalog.products.update");
      const { productId } = parseOrThrow(productOptionsParamsSchema, request.params);
      const { combinations } = parseOrThrow(productOptionsSchema, request.body ?? {});
      // Whoever may add a product writes its first stock; on one already there it is stock work.
      if (!permissions.has("catalog.products.create"))
        for (const row of combinations) assertMayStock(permissions, row.stockQuantity);
      const mayDelete = permissions.has("catalog.products.delete");
      response
        .status(200)
        .json(await setProductOptions(store.id, productId, combinations, mayDelete));
    })
  );
}

export function registerOptionListRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/catalog/option-lists",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      response.status(200).json({ storeSlug: store.slug, lists: await listOptionLists(store.id) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/catalog/option-lists",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const list = parseOrThrow(optionListSchema, request.body ?? {});
      response.status(200).json({ list: await saveOptionList(store.id, list) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/option-lists/:listId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { listId } = parseOrThrow(optionListParamsSchema, request.params);
      await deleteOptionList(store.id, listId);
      response.status(204).end();
    })
  );
}
