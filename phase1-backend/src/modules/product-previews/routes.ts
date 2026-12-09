/**
 * Phase 33 (ق-271, ق-281) — the merchant mints a preview link (`catalog.products.update`, the
 * code that publishes); whoever holds it reads the product page and its pictures for 24 hours.
 * Nothing here is cacheable or indexable: the answer changes the moment the link dies.
 */
import type { Express, Response } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  asyncRoute,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
} from "../../http/shared.js";
import {
  createProductPreview,
  previewedProductId,
  previewImage,
} from "../../services/product-previews.service.js";
import { publicProduct } from "../../services/storefront/catalog.js";
import { getProductImageBytes } from "../../services/product-image-storage.service.js";
import {
  DEFAULT_SERVED_VARIANT,
  isVariantName,
  variantObjectKey,
} from "../../services/image-variants.service.js";

function privateAnswer(response: Response) {
  response.setHeader("cache-control", "private, no-store");
  response.setHeader("x-robots-tag", "noindex, nofollow");
}

export function registerProductPreviewRoutes(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/catalog/products/:productId/preview-links",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const link = await createProductPreview(store.id, request.params.productId);
      response.status(201).json({
        ...link,
        path: `/store/${store.slug}/preview/${link.token}`,
      });
    })
  );
  app.get(
    "/store/:storeSlug/preview/:token",
    asyncRoute(async (request, response) => {
      privateAnswer(response);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const { productId, expiresAt } = await previewedProductId(store.id, request.params.token);
      response.status(200).json({
        storeSlug: store.slug,
        preview: { expiresAt },
        product: await publicProduct(store.id, productId, true),
      });
    })
  );
  app.get(
    "/store/:storeSlug/preview/:token/images/:imageId",
    asyncRoute(async (request, response) => {
      privateAnswer(response);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const image = await previewImage(store.id, request.params.token, request.params.imageId);
      // Unlike the public picture (immutable for a year), these die with the link.
      response.setHeader("cache-control", "private, no-store");
      const variant = isVariantName(request.query.v) ? request.query.v : DEFAULT_SERVED_VARIANT;
      const objectKey = image.variantSet
        ? variantObjectKey(image.objectKey, variant)
        : image.objectKey;
      response.type(image.contentType).send(await getProductImageBytes(objectKey));
    })
  );
}
