/**
 * ق-478 — removing a picture of a saved product and putting the pictures in order. Both change
 * the product, so they ride `catalog.products.update`, the code that uploads them.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  productImageOrderSchema,
  productImageParamsSchema,
  productImagesParamsSchema,
} from "../../http/schemas/product-images.schema.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { orderProductImages, removeProductImage } from "../../services/product-images.service.js";

export function registerProductImageRoutes(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/images/order",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { productId } = parseOrThrow(productImagesParamsSchema, request.params);
      const { imageIds } = parseOrThrow(productImageOrderSchema, request.body ?? {});
      const images = await orderProductImages(store.id, productId, imageIds);
      response.status(200).json({ images });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/products/:productId/images/:imageId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { productId, imageId } = parseOrThrow(productImageParamsSchema, request.params);
      const images = await removeProductImage(store.id, productId, imageId);
      response.status(200).json({ images });
    })
  );
}
