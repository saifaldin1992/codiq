/**
 * A product's pictures — split from product-catalog.service.ts (ق-478): uploading them, removing
 * one and putting them in order, on a product that is already saved, published or not. The first
 * picture is the one the shop, the market and the share card show.
 */
import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import { assertWithinPlanLimit } from "./entitlement.service.js";
import {
  deleteProductImageObjects,
  productImageObjectKeys,
  putProductImage,
  renderProductImage,
} from "./product-image-storage.service.js";
import { LIVE } from "./soft-delete/constants.js";

/** ق-478: the most pictures one product carries, however many uploads they came in. */
const PRODUCT_IMAGES_MAX = 8;

const IMAGE_FIELDS = { id: true, contentType: true, byteSize: true, sortOrder: true } as const;
const IN_ORDER = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];

const noProduct = () => new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");

/** The product's row, locked: two uploads, or an upload and a reorder, take turns. */
async function lockProduct(tx: Prisma.TransactionClient, storeId: string, productId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM products
    WHERE id = ${productId}::uuid AND store_id = ${storeId}::uuid AND deleted_at IS NULL
    FOR UPDATE`;
  if (!rows.length) throw noProduct();
}

function refuseTooMany(held: number, more: number) {
  if (held + more <= PRODUCT_IMAGES_MAX) return;
  throw new HttpError(
    422,
    "PRODUCT_IMAGES_FULL",
    `للمنتج ${PRODUCT_IMAGES_MAX} صور كحد أقصى، وعليه الآن ${held}. احذف صورة ثم أضف غيرها.`
  );
}

/** The merchant this store's pictures are charged to, once the product is known to be his. */
async function ownerOf(db: PrismaClient, storeId: string, productId: string, more: number) {
  const product = await db.product.findFirst({
    where: { id: productId, storeId, ...LIVE },
    select: { _count: { select: { images: true } }, store: { select: { merchantId: true } } },
  });
  if (!product) throw noProduct();
  refuseTooMany(product._count.images, more);
  return product.store.merchantId;
}

export async function addProductImages(
  storeId: string,
  productId: string,
  files: Express.Multer.File[]
) {
  const db = await dbForStoreWrite(storeId);
  // Phase 16: image storage is a plan entitlement; refuse before any byte is uploaded.
  const merchantId = await ownerOf(db, storeId, productId, files.length);
  // ق-238 — RENDER FIRST, THEN ASK THE METER, THEN UPLOAD.
  //
  // The meter used to be charged `file.size`: what the merchant SENT. Since the
  // platform now re-encodes, that number is roughly twelve times what the bucket
  // will hold, so a merchant was billed against his plan for bytes that were
  // never stored — and hit a wall he had not actually reached.
  //
  // Rendering before the check keeps phase 16's invariant intact («refuse before
  // any byte is uploaded») while making the number true. Holding the renders in
  // memory costs almost nothing: eight cards are ~4 MB, against the source
  // buffers multer is already holding.
  const rendered = [];
  for (const file of files) rendered.push(await renderProductImage(file));
  const incomingMb = Math.ceil(
    rendered.reduce((sum, set) => sum + set.totalBytes, 0) / (1024 * 1024)
  );
  await assertWithinPlanLimit(db, merchantId, "max_image_storage_mb", Math.max(1, incomingMb));
  return storeSets(db, storeId, productId, rendered);
}

/** The new rows, after the ones the product already has. */
async function writeRows(
  tx: Prisma.TransactionClient,
  storeId: string,
  productId: string,
  uploaded: StoredSet[]
) {
  await lockProduct(tx, storeId, productId);
  const held = await tx.productImage.aggregate({
    where: { productId, storeId },
    _count: true,
    _max: { sortOrder: true },
  });
  refuseTooMany(held._count, uploaded.length);
  const created = [];
  let sortOrder = held._max.sortOrder ?? -1;
  for (const set of uploaded) {
    sortOrder += 1;
    created.push(
      await tx.productImage.create({
        data: { storeId, productId, ...set, sortOrder },
        select: IMAGE_FIELDS,
      })
    );
  }
  if (imageWriteHooks.beforeCommit) await imageWriteHooks.beforeCommit();
  return created;
}

type RenderedSet = Awaited<ReturnType<typeof renderProductImage>>;
type StoredSet = Awaited<ReturnType<typeof putProductImage>>;

async function storeSets(
  db: PrismaClient,
  storeId: string,
  productId: string,
  rendered: RenderedSet[]
) {
  // D-72 — WHOLE OR NOT AT ALL.
  //
  // This was a loop of put-then-insert, one file at a time, with no transaction
  // around the rows and no cleanup around the objects. A failure on the third
  // file left the first two committed — a half gallery the merchant reconciles
  // by eye — and a failure on the INSERT after a successful put left an orphan
  // in the bucket: bytes charged to his plan that no screen shows and no delete
  // ever reaches.
  //
  // Now every set is put first, and the rows are written in ONE transaction.
  // Anything that fails after the first put deletes what was put — best effort,
  // like the trash purger, because the database is the record of truth and a
  // storage hiccup during cleanup must not turn a refused upload into a 500 that
  // hides the real reason.
  const uploaded: StoredSet[] = [];
  try {
    for (const set of rendered) uploaded.push(await putProductImage(storeId, productId, set));
    const images = await db.$transaction((tx) => writeRows(tx, storeId, productId, uploaded));
    // Marketplace M12: the product's fingerprint for «البحث بالصورة», after the commit and off
    // the request.
    afterImageCommit(productId);
    return images;
  } catch (error) {
    await deleteProductImageObjects(
      uploaded.flatMap((image) => productImageObjectKeys(image))
    ).catch(() => {
      /* best effort — the error below is the one that matters */
    });
    throw error;
  }
}

/**
 * The seam D-72's suite fails through: fires inside the transaction after every
 * row is written and before it commits — the worst moment for the database to
 * go away. Production never sets it; same shape as `inventoryWriteHooks`.
 */
export const imageWriteHooks: { beforeCommit: null | (() => Promise<void>) } = {
  beforeCommit: null,
};

/**
 * Marketplace M12 sets this (modules/market-visual) so a new picture is
 * fingerprinted for image search without this service importing the module.
 */
export const imageCommitListeners: ((productId: string) => void)[] = [];
function afterImageCommit(productId: string) {
  for (const listener of imageCommitListeners) {
    try {
      listener(productId);
    } catch {
      /* a listener never fails an upload */
    }
  }
}

export async function productImageForStore(storeId: string, productId: string, imageId: string) {
  // PG-2: the image itself has no deleted_at (plan §0 — the alleged "public
  // image leak" was a fabricated fact); the guard is on the PARENT product, so a
  // trashed product's images stop being served the instant it is deleted.
  const db = await dbForStore(storeId);
  const image = await db.productImage.findFirst({
    where: { id: imageId, storeId, productId, product: { deletedAt: null } },
    select: { objectKey: true, contentType: true, variantSet: true },
  });
  if (!image)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "صورة المنتج غير موجودة في هذا المتجر.");
  return image;
}

const picturesOf = (tx: Prisma.TransactionClient, storeId: string, productId: string) =>
  tx.productImage.findMany({
    where: { productId, storeId },
    select: IMAGE_FIELDS,
    orderBy: IN_ORDER,
  });

/** Removes one picture: the row first, then its stored copies. The rest keep their order. */
export async function removeProductImage(storeId: string, productId: string, imageId: string) {
  const db = await dbForStoreWrite(storeId);
  const { gone, images } = await db.$transaction(async (tx) => {
    await lockProduct(tx, storeId, productId);
    const gone = await tx.productImage.findFirst({
      where: { id: imageId, storeId, productId },
      select: { id: true, objectKey: true, variantSet: true },
    });
    if (!gone)
      throw new HttpError(404, "RESOURCE_NOT_FOUND", "صورة المنتج غير موجودة في هذا المتجر.");
    await tx.productImage.delete({ where: { id: gone.id } });
    return { gone, images: await picturesOf(tx, storeId, productId) };
  });
  await deleteProductImageObjects(productImageObjectKeys(gone));
  return images;
}

/** Puts the product's pictures in the order sent, which names every one of them once. */
export async function orderProductImages(storeId: string, productId: string, imageIds: string[]) {
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(async (tx) => {
    await lockProduct(tx, storeId, productId);
    const held = new Set((await picturesOf(tx, storeId, productId)).map((image) => image.id));
    const once = new Set(imageIds).size === imageIds.length;
    if (!once || imageIds.length !== held.size || imageIds.some((id) => !held.has(id)))
      throw new HttpError(
        409,
        "PRODUCT_IMAGES_CHANGED",
        "تغيّرت صور المنتج منذ فتحتَ الصفحة. راجعها ثم رتّبها من جديد."
      );
    for (let sortOrder = 0; sortOrder < imageIds.length; sortOrder += 1)
      await tx.productImage.update({ where: { id: imageIds[sortOrder] }, data: { sortOrder } });
    return picturesOf(tx, storeId, productId);
  });
}
