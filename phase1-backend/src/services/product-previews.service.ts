/**
 * Phase 33 (ق-271, ق-281) — a 24-hour link to a product shoppers cannot see yet.
 *
 * The merchant asks for a link to a draft or a hidden product and sends it to whoever should see
 * the page first. The token is 32 random bytes shown once; only its SHA-256 is stored. The day's
 * limit is the database's: the row's expiry is its default, and a CHECK refuses a longer one.
 *
 * Reading a link never makes the product public: the catalog, its search, its rails and the cart
 * still read live products only. A link answers for its own product, in its own store, while it
 * lives — then 410, so the person holding it knows to ask for a new one.
 */
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import { hash, randomGuestToken } from "./storefront/shared.js";

/** A new link for an unpublished product; the store's expired links are cleared on the way. */
export async function createProductPreview(storeId: string, productId: string) {
  const db = await dbForStoreWrite(storeId);
  const product = await db.product.findFirst({
    where: { id: productId, storeId, deletedAt: null },
    select: { isActive: true },
  });
  if (!product) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  if (product.isActive)
    throw new HttpError(
      409,
      "PRODUCT_ALREADY_PUBLISHED",
      "المنتج منشور ويراه الزبائن — شارك رابطه العاديّ بدل رابط المعاينة."
    );
  const token = randomGuestToken();
  await db.productPreviewLink.deleteMany({ where: { storeId, expiresAt: { lte: new Date() } } });
  const link = await db.productPreviewLink.create({
    data: { storeId, productId, tokenHash: hash(token) },
    select: { expiresAt: true },
  });
  return { token, expiresAt: link.expiresAt };
}

/**
 * The product a link points at, or why it no longer answers: expired (410), or published since
 * (409 with the product's id, so the page can send the visitor to the real one).
 */
export async function previewedProductId(storeId: string, token: string) {
  const link = await (
    await dbForStore(storeId)
  ).productPreviewLink.findFirst({
    where: { storeId, tokenHash: hash(token), product: { deletedAt: null } },
    select: { productId: true, expiresAt: true, product: { select: { isActive: true } } },
  });
  if (!link) throw new HttpError(404, "PREVIEW_LINK_NOT_FOUND", "رابط المعاينة غير صحيح.");
  if (link.expiresAt <= new Date())
    throw new HttpError(
      410,
      "PREVIEW_LINK_EXPIRED",
      "انتهت صلاحيّة رابط المعاينة (٢٤ ساعة). اطلب من المتجر رابطاً جديداً."
    );
  if (link.product.isActive)
    throw new HttpError(409, "PRODUCT_ALREADY_PUBLISHED", "نُشر المنتج — صفحته متاحة للجميع.", {
      productId: link.productId,
    });
  return { productId: link.productId, expiresAt: link.expiresAt };
}

/** One of the linked product's own pictures, while the link lives. */
export async function previewImage(storeId: string, token: string, imageId: string) {
  const { productId } = await previewedProductId(storeId, token);
  const image = await (
    await dbForStore(storeId)
  ).productImage.findFirst({
    where: { id: imageId, productId, storeId },
    select: { objectKey: true, contentType: true, variantSet: true },
  });
  if (!image) throw new HttpError(404, "RESOURCE_NOT_FOUND", "صورة المنتج غير موجودة.");
  return image;
}
