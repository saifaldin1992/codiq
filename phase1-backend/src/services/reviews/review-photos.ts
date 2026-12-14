/**
 * Ideas study س-6 — up to three photos with a review: what the parcel really looked like.
 *
 * A photo is part of a review, never a thing of its own, so the review's rules carry it:
 *   - only the author of a live (verified-buyer) review adds one — no review, no photo;
 *   - the merchant's «hide» hides the photos with the text (the score still counts, CD-2);
 *   - a withdrawn review takes its photos with it, rows and bytes.
 * The bytes are the store image pipeline's: the same validator, the EXIF stripped (a photo taken
 * at home carries where home is), a `reviews/<store>/` prefix.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import {
  deleteReviewPhotoObjects,
  getStoreLogoBytes,
  putReviewPhoto,
} from "../storage/store-images.js";

const REVIEW_PHOTOS_MAX = 3;

const notFound = () => new HttpError(404, "RESOURCE_NOT_FOUND", "الصورة غير موجودة.");

function limitReached() {
  return new HttpError(
    409,
    "REVIEW_PHOTOS_LIMIT",
    `حتّى ${REVIEW_PHOTOS_MAX} صور لكلّ مراجعة. احذف صورة لتضيف أخرى.`
  );
}

export async function addReviewPhoto(
  storeId: string,
  customerId: string,
  productId: string,
  file: Express.Multer.File | undefined
) {
  if (!file) throw new HttpError(422, "IMAGE_REQUIRED", "اختر صورة لإرفاقها.");
  const db = await dbForStoreWrite(storeId);
  const review = await db.productReview.findFirst({
    where: { storeId, productId, customerId, withdrawnAt: null },
    select: { id: true, _count: { select: { photos: true } } },
  });
  if (!review)
    throw new HttpError(
      409,
      "REVIEW_PHOTO_NEEDS_REVIEW",
      "اكتب تقييمك أوّلاً، ثمّ أرفق الصور معه."
    );
  if (review._count.photos >= REVIEW_PHOTOS_MAX) throw limitReached();
  const stored = await putReviewPhoto(storeId, file);
  try {
    // The count again, under the review's row lock: two uploads at once must not make four.
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM product_reviews WHERE id = ${review.id}::uuid FOR UPDATE`;
      const held = await tx.productReviewPhoto.count({ where: { reviewId: review.id } });
      if (held >= REVIEW_PHOTOS_MAX) throw limitReached();
      const photo = await tx.productReviewPhoto.create({
        data: { storeId, reviewId: review.id, ...stored },
        select: { id: true },
      });
      return { photo };
    });
  } catch (error) {
    await deleteReviewPhotoObjects([stored.objectKey]).catch(() => undefined);
    throw error;
  }
}

/** The author removes one of his photos; anyone else's id reads as not found. */
export async function removeOwnReviewPhoto(storeId: string, customerId: string, photoId: string) {
  if (!UUID_PATTERN.test(photoId)) throw notFound();
  const db = await dbForStoreWrite(storeId);
  const photo = await db.productReviewPhoto.findFirst({
    where: { id: photoId, storeId, review: { customerId, withdrawnAt: null } },
    select: { id: true, objectKey: true },
  });
  if (!photo) throw notFound();
  await db.productReviewPhoto.delete({ where: { id: photo.id } });
  await deleteReviewPhotoObjects([photo.objectKey]);
}

/** After the shopper withdraws his review: its photos go with it. */
export async function dropReviewPhotos(storeId: string, reviewId: string) {
  const db = await dbForStoreWrite(storeId);
  const where = { storeId, reviewId, review: { withdrawnAt: { not: null } } };
  const keys = await db.productReviewPhoto.findMany({ where, select: { objectKey: true } });
  await db.productReviewPhoto.deleteMany({ where });
  await deleteReviewPhotoObjects(keys.map((row) => row.objectKey));
}

/** The bytes, for anyone — but only of a review a shopper may see (live and not hidden). */
export async function reviewPhotoBytes(storeId: string, photoId: string) {
  if (!UUID_PATTERN.test(photoId)) throw notFound();
  const db = await dbForStore(storeId);
  const photo = await db.productReviewPhoto.findFirst({
    where: { id: photoId, storeId, review: { withdrawnAt: null, hiddenAt: null } },
    select: { objectKey: true, contentType: true },
  });
  if (!photo) throw notFound();
  return { contentType: photo.contentType, bytes: await getStoreLogoBytes(photo.objectKey) };
}

/** Each review on a page carries its photos — none while the merchant hides it. */
type Listed = { id: string; hidden?: boolean; hiddenAt?: Date | null };
export async function withReviewPhotos<T extends { reviews: Listed[] }>(
  store: { id: string },
  page: T
) {
  const db = await dbForStore(store.id);
  const rows = await db.productReviewPhoto.findMany({
    where: { storeId: store.id, reviewId: { in: page.reviews.map((review) => review.id) } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: page.reviews.length * REVIEW_PHOTOS_MAX,
    select: { id: true, reviewId: true },
  });
  const reviews = page.reviews.map((review) => ({
    ...review,
    photos: (review.hidden ?? review.hiddenAt != null)
      ? []
      : rows
          .filter((row) => row.reviewId === review.id)
          .map((row) => ({ id: row.id })),
  }));
  return { ...page, reviews };
}
