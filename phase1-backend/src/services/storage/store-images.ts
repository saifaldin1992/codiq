/**
 * Object storage — store-images. Split verbatim from
 * product-image-storage.service.ts (review batch 3, ت-٤);
 * product-image-storage.service.ts re-exports what it always exported.
 */
import { cardPicture, stripImageMetadata } from "../image-variants.service.js";
import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { uploadSource } from "../work/files.js";
import { validateStoreImage } from "./validate.js";
import { s3Config, client, getProductImageBytes, deleteStoredObjects } from "./bucket.js";

/**
 * One store-sized image under `prefix`: the store validator, the EXIF stripped (a photo taken at
 * home carries where home is), a random name. Every put in this file is this with its own prefix.
 */
async function putStoreImageUnder(prefix: string, file: Express.Multer.File) {
  const detected = validateStoreImage(file);
  const body = await stripImageMetadata(uploadSource(file), detected.contentType);
  return keepUnder(prefix, { body, ...detected });
}

type Drawn = { body: Buffer; contentType: string; extension: string };
async function keepUnder(prefix: string, { body, contentType, extension }: Drawn) {
  const config = s3Config();
  const objectKey = `${prefix}/${randomUUID()}.${extension}`;
  await client(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
      Body: body,
      ContentType: contentType,
      ContentLength: body.length,
    })
  );
  return { objectKey, contentType, byteSize: body.length };
}

/**
 * ق-198 — the storefront's own large images.
 *
 * The same validator, the same bucket and the same delete loop as a product
 * image: a banner is a product image that belongs to the store rather than to
 * one product, and inventing a second pipeline for it would have meant a second
 * magic-byte check to keep honest and a second thing the plan meter could miss.
 * Only the key prefix differs, so anners/ is greppable in the bucket.
 */
export async function putStoreBanner(storeId: string, file: Express.Multer.File) {
  return putStoreImageUnder(`banners/${storeId}`, file);
}

export async function getStoreBannerBytes(objectKey: string) {
  return getProductImageBytes(objectKey);
}

/** Best-effort, exactly like the product-image delete: the bytes are already unwanted. */
export async function deleteStoreBannerObjects(objectKeys: readonly string[]) {
  await deleteStoredObjects(objectKeys, "store-banner");
}

/**
 * ق-199, ق-509 — the pictures of a store's look: one of each per store, replaced rather than
 * listed, and otherwise a banner. Each has its own prefix, so it is greppable in the bucket.
 */
const LOOK_PREFIX = { logo: "logos", icon: "app-icons", cover: "covers" } as const;

export async function putStoreLookPicture(
  picture: keyof typeof LOOK_PREFIX,
  storeId: string,
  file: Express.Multer.File
) {
  return putStoreImageUnder(`${LOOK_PREFIX[picture]}/${storeId}`, file);
}

export async function getStoreLogoBytes(objectKey: string) {
  return getProductImageBytes(objectKey);
}

export async function deleteStoreLookObjects(objectKeys: readonly string[]) {
  await deleteStoredObjects(objectKeys, "store-look");
}

/**
 * Marketplace M3 — the platform's own market images (banners). Same validator
 * and bucket as every store image; no plan meter, because the platform pays.
 */
export async function putMarketImage(
  kind: "banners" | "avatars" | "tickets" | "reel-posters" | "identity" | "agencies" | "brands",
  file: Express.Multer.File
) {
  return putStoreImageUnder(`market/${kind}`, file);
}

export async function deleteMarketImageObjects(objectKeys: readonly string[]) {
  await deleteStoredObjects(objectKeys, "market-image");
}

/** Ideas study س-6 — a shopper's photo with his review; its own prefix, per store. */
export async function putReviewPhoto(storeId: string, file: Express.Multer.File) {
  return putStoreImageUnder(`reviews/${storeId}`, file);
}

export async function deleteReviewPhotoObjects(objectKeys: readonly string[]) {
  await deleteStoredObjects(objectKeys, "review-photo");
}

/** ق-535 — a category's picture, drawn no larger than the card it stands in. */
export async function putCategoryPicture(storeId: string, file: Express.Multer.File) {
  validateStoreImage(file);
  const body = await cardPicture(uploadSource(file));
  const webp = { contentType: "image/webp", extension: "webp" };
  return keepUnder(`categories/${storeId}`, { body, ...webp });
}

export async function deleteCategoryPictures(objectKeys: readonly string[]) {
  await deleteStoredObjects(objectKeys, "category-picture");
}
