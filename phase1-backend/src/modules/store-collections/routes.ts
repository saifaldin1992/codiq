/**
 * Phase 33 (ق-271, ق-279) — the merchant curates collections (`settings.manage`, the same code
 * as the front page's banners and sections); the shopper lists the active ones. Each rail's
 * products come from the catalog route with `collectionId`, through the one card projection.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  createStoreCollection,
  deleteStoreCollection,
  listStoreCollections,
  publicCollections,
  setCollectionProducts,
  updateStoreCollection,
} from "../../services/store-collections.service.js";
import { listPinned, setPinned } from "../../services/pinned-products.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  collectionProductsSchema,
  createStoreCollectionSchema,
  pinnedProductsSchema,
  updateStoreCollectionSchema,
} from "../../http/schemas/store-collections.schema.js";
import {
  asyncRoute,
  cachePublicStorefront,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
} from "../../http/shared.js";

export function registerStoreCollectionRoutes(app: Express) {
  registerMerchantSide(app);
  registerPinned(app);
  app.get(
    "/store/:storeSlug/collections",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      cachePublicStorefront(response);
      response.status(200).json({ storeSlug: store.slug, ...(await publicCollections(store.id)) });
    })
  );
}

/** ق-536: the products at the front of the store. */
function registerPinned(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/pinned-products",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      response.status(200).json({ storeSlug: store.slug, ...(await listPinned(store.id)) });
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/pinned-products",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const { productIds } = parseOrThrow(pinnedProductsSchema, request.body ?? {});
      const pinned = await setPinned(store.id, productIds);
      response.status(200).json({ storeSlug: store.slug, ...pinned });
    })
  );
}

function registerMerchantSide(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/collections",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "settings.manage");
      response
        .status(200)
        .json({ storeSlug: store.slug, ...(await listStoreCollections(store.id)) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/collections",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const body = parseOrThrow(createStoreCollectionSchema, request.body ?? {});
      response.status(201).json({ collection: await createStoreCollection(store.id, body) });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/collections/:collectionId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const body = parseOrThrow(updateStoreCollectionSchema, request.body ?? {});
      const collection = await updateStoreCollection(store.id, request.params.collectionId, body);
      response.status(200).json({ collection });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/collections/:collectionId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      await deleteStoreCollection(store.id, request.params.collectionId);
      response.status(204).end();
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/collections/:collectionId/products",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "settings.manage");
      const { productIds } = parseOrThrow(collectionProductsSchema, request.body ?? {});
      const collection = await setCollectionProducts(
        store.id,
        request.params.collectionId,
        productIds
      );
      response.status(200).json({ collection });
    })
  );
}
