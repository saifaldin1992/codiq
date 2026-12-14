/**
 * Ideas study س-6 — the photos of a review. The author adds and removes them (his session on
 * THIS store, proven before multer buffers a byte); anyone may look at those of a review a
 * shopper may see. Registered by the reviews module, beside the review it belongs to.
 */
import type { Express, Request } from "express";
import multer from "multer";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import {
  asyncRoute,
  authenticatedUpload,
  limitStorefrontWrite,
  limitUpload,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
  uploadLimits,
} from "../shared.js";
import { storeImageConstraints } from "../../services/product-image-storage.service.js";
import {
  addReviewPhoto,
  removeOwnReviewPhoto,
  reviewPhotoBytes,
} from "../../services/reviews/review-photos.js";

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: 1 }),
});

async function guardPhotoUpload(request: Request) {
  requireTrustedWriteOrigin(request);
  const { store, customer } = await requireStorefrontCustomer(request);
  await limitUpload("review_photo_upload", `${store.id}:${customer.id}`);
}

export function registerReviewPhotoRoutes(app: Express) {
  app.post(
    "/store/:storeSlug/products/:productId/reviews/mine/photos",
    authenticatedUpload(guardPhotoUpload, photoUpload.single("image")),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      await assertCapabilityAvailable("cx.reviews", store);
      response
        .status(201)
        .json(await addReviewPhoto(store.id, customer.id, request.params.productId, request.file));
    })
  );
  app.delete(
    "/store/:storeSlug/reviews/mine/photos/:photoId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      await limitStorefrontWrite(request, "review_write", `customer:${customer.id}`, 30);
      await removeOwnReviewPhoto(store.id, customer.id, request.params.photoId);
      response.status(204).end();
    })
  );
  app.get(
    "/store/:storeSlug/reviews/photos/:photoId",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const photo = await reviewPhotoBytes(store.id, request.params.photoId);
      // Short: a photo the merchant hides must leave caches soon, not in a day.
      response.setHeader("cache-control", "public, max-age=300");
      response.setHeader("content-disposition", "inline");
      response.status(200).contentType(photo.contentType).send(Buffer.from(photo.bytes));
    })
  );
}
