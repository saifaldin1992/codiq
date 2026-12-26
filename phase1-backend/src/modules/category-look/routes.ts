/**
 * ق-535 — how the store's categories look: their order, which are hidden, and their pictures.
 *
 *   merchant  PUT /…/catalog/categories/order · PUT /…/:categoryId/hidden
 *             POST and DELETE /…/:categoryId/picture                 (catalog.categories.manage)
 *   shopper   GET /store/:storeSlug/categories/:categoryId/picture
 */
import type { Express, Request } from "express";
import multer from "multer";
import { HttpError } from "../../auth/auth.errors.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import {
  categoryHiddenSchema,
  categoryOrderSchema,
  categoryParamsSchema,
} from "../../http/schemas/category-look.schema.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
  uploadLimits,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { storeImageConstraints } from "../../services/product-image-storage.service.js";
import { arrangeCategories, categoryPicture, hideCategory, setCategoryPicture } from "./service.js";

const MANAGE = "catalog.categories.manage";
const idOf = (request: Request) => parseOrThrow(categoryParamsSchema, request.params).categoryId;

/** Memory storage: a picture is checked from its BYTES before it is stored. */
const picture = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: 1 }),
}).single("image");

/** 19-د: the permission is proven before multer buffers a byte (`authenticatedUpload`). */
async function guardPicture(request: Request) {
  requireTrustedWriteOrigin(request);
  const { store, actor } = await requireStoreActor(request, MANAGE);
  await limitUpload("category_picture", `${store.id}:${actor.kind}:${actor.id}`);
}

function registerOrderAndHiding(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/catalog/categories/order",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, MANAGE);
      const { categoryIds } = parseOrThrow(categoryOrderSchema, request.body ?? {});
      await arrangeCategories(store.id, categoryIds);
      response.status(204).end();
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/catalog/categories/:categoryId/hidden",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, MANAGE);
      const { hidden } = parseOrThrow(categoryHiddenSchema, request.body ?? {});
      await hideCategory(store.id, idOf(request), hidden);
      response.status(204).end();
    })
  );
}

export function registerCategoryLookRoutes(app: Express) {
  registerOrderAndHiding(app);
  app.post(
    "/merchant/stores/:storeSlug/catalog/categories/:categoryId/picture",
    authenticatedUpload(guardPicture, picture),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, MANAGE);
      if (!request.file) throw new HttpError(422, "IMAGE_REQUIRED", "اختر صورة للقسم.");
      const set = await setCategoryPicture(store, idOf(request), request.file);
      response.status(200).json(set);
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/catalog/categories/:categoryId/picture",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, MANAGE);
      await setCategoryPicture(store, idOf(request), null);
      response.status(204).end();
    })
  );
  app.get(
    "/store/:storeSlug/categories/:categoryId/picture",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const { bytes, contentType } = await categoryPicture(store.id, idOf(request));
      // The address changes with the picture (store-pictures.ts), so it is kept for a year.
      response.set("cache-control", "public, max-age=31536000, immutable");
      response.status(200).contentType(contentType).send(bytes);
    })
  );
}
