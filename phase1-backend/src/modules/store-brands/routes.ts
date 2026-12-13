/**
 * Ideas study ك-3 — brands. The merchant's list rides `catalog.products.view` (the editor's
 * select needs it); adding, renaming and deleting a brand is `catalog.categories.manage`, the
 * code that shapes how the catalog is browsed; putting a product under a brand is
 * `catalog.products.update`. The storefront's list is public, like its categories.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  asyncRoute,
  cachePublicStorefront,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  brandParamsSchema,
  productBrandParamsSchema,
  productBrandSchema,
  storeBrandNameSchema,
} from "../../http/schemas/store-brands.schema.js";
import {
  addStoreBrand,
  removeStoreBrand,
  renameStoreBrand,
  setProductBrand,
  storeBrands,
  storefrontBrands,
} from "./service.js";

export function registerStoreBrandRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/brands",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "catalog.products.view");
      response.status(200).json({ storeSlug: store.slug, brands: await storeBrands(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/brands",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      const { name } = parseOrThrow(storeBrandNameSchema, request.body ?? {});
      response.status(201).json({ brand: await addStoreBrand(store.id, name) });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/brands/:brandId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      const { brandId } = parseOrThrow(brandParamsSchema, request.params);
      const { name } = parseOrThrow(storeBrandNameSchema, request.body ?? {});
      response.status(200).json({ brand: await renameStoreBrand(store.id, brandId, name) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/brands/:brandId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.categories.manage");
      const { brandId } = parseOrThrow(brandParamsSchema, request.params);
      await removeStoreBrand(store.id, brandId);
      response.status(204).end();
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/catalog/products/:productId/brand",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "catalog.products.update");
      const { productId } = parseOrThrow(productBrandParamsSchema, request.params);
      const { brandId } = parseOrThrow(productBrandSchema, request.body ?? {});
      response.status(200).json({ product: await setProductBrand(store.id, productId, brandId) });
    })
  );
  app.get(
    "/store/:storeSlug/brands",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      cachePublicStorefront(response);
      response
        .status(200)
        .json({ storeSlug: store.slug, brands: await storefrontBrands(store.id) });
    })
  );
}
