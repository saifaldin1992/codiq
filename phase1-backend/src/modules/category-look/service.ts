/** ق-535 — a category's place, whether shoppers see it, and its picture. */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { assertImageReplacementAllowed } from "../../services/entitlement.service.js";
import { inCategoryRoom } from "../../services/entitlement/category-room.js";
import { showPutAwayCategory } from "../../services/plan-fit/by-hand.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { getProductImageBytes } from "../../services/storage/bucket.js";
import { deleteCategoryPictures, putCategoryPicture } from "../../services/storage/store-images.js";
import { storeCategoryPicturePath } from "../../services/store-pictures.js";

const gone = () => new HttpError(404, "CATEGORY_NOT_FOUND", "التصنيف غير موجود في هذا المتجر.");

/** Each takes the place it was sent in. One another device added meanwhile goes after them. */
export async function arrangeCategories(storeId: string, categoryIds: string[]) {
  const db = await dbForStoreWrite(storeId);
  await db.$executeRaw(Prisma.sql`
    UPDATE product_categories c
       SET position = COALESCE(sent.place, ${categoryIds.length + 1})
      FROM product_categories kept
      LEFT JOIN unnest(${categoryIds}::uuid[]) WITH ORDINALITY AS sent(id, place)
             ON sent.id = kept.id
     WHERE c.id = kept.id AND kept.store_id = ${storeId}::uuid`);
}

export async function hideCategory(storeId: string, id: string, hidden: boolean) {
  const db = await dbForStoreWrite(storeId);
  const where = { id, storeId, ...LIVE };
  const category = await db.productCategory.findFirst({ where, select: { planHiddenAt: true } });
  if (!category) throw gone();
  if (!category.planHiddenAt) await db.productCategory.updateMany({ where, data: { hidden } });
  // ق-559: shown again by hand, it takes a place in the plan like a new one.
  else if (!hidden) await inCategoryRoom(storeId, (tx) => showPutAwayCategory(tx, id));
}

type Store = { id: string; slug: string; merchantId: string };

/** `file` null takes the picture away. The replaced bytes go only once the row is written. */
export async function setCategoryPicture(
  store: Store,
  id: string,
  file: Express.Multer.File | null
) {
  const db = await dbForStoreWrite(store.id);
  const where = { id, storeId: store.id, ...LIVE };
  const before = await db.productCategory.findFirst({ where });
  if (!before) throw gone();
  if (file)
    await assertImageReplacementAllowed(
      store.merchantId,
      file.size,
      before.imageByteSize,
      "لحفظ صورة القسم"
    );
  const kept = file ? await putCategoryPicture(store.id, file) : null;
  const data = {
    imageObjectKey: kept?.objectKey ?? null,
    imageContentType: kept?.contentType ?? null,
    imageByteSize: kept?.byteSize ?? null,
  };
  try {
    const { count } = await db.productCategory.updateMany({ where, data });
    if (!count) throw gone();
  } catch (error) {
    if (kept) await deleteCategoryPictures([kept.objectKey]);
    throw error;
  }
  if (before.imageObjectKey) await deleteCategoryPictures([before.imageObjectKey]);
  return { imageUrl: storeCategoryPicturePath(store.slug, id, data.imageObjectKey) };
}

export async function categoryPicture(storeId: string, id: string) {
  const db = await dbForStore(storeId);
  const row = await db.productCategory.findFirst({ where: { id, storeId, ...LIVE } });
  if (!row?.imageObjectKey || !row.imageContentType)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا توجد صورة هنا.");
  return {
    bytes: await getProductImageBytes(row.imageObjectKey),
    contentType: row.imageContentType,
  };
}
