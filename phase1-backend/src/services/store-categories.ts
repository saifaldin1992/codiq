/** ق-535 — the order of a store's categories, the same on the dashboard and in the store. */
import type { Prisma } from "@prisma/client";
import { dbForStore } from "../db/tenant-router.js";
import { LIVE } from "./soft-delete/constants.js";
import { storeCategoryPicturePath } from "./store-pictures.js";

/** All places are zero until he arranges them once; until then, by name. */
export const CATEGORY_ORDER = [
  { position: "asc" },
  { name: "asc" },
  { id: "asc" },
] satisfies Prisma.ProductCategoryOrderByWithRelationInput[];

export async function listCategories(store: { id: string; slug: string }) {
  const db = await dbForStore(store.id);
  const rows = await db.productCategory.findMany({
    where: { storeId: store.id, ...LIVE },
    select: {
      ...{ id: true, name: true, parentCategoryId: true, createdAt: true },
      ...{ hidden: true, imageObjectKey: true },
      // PG-2: the nested count needs its own LIVE filter, or it counts what is in the trash.
      _count: { select: { products: { where: LIVE } } },
    },
    orderBy: CATEGORY_ORDER,
  });
  return rows.map(({ imageObjectKey, ...category }) => ({
    ...category,
    imageUrl: storeCategoryPicturePath(store.slug, category.id, imageObjectKey),
  }));
}

/** A new category goes last once the merchant has arranged them. */
export async function nextCategoryPosition(storeId: string) {
  const db = await dbForStore(storeId);
  const last = await db.productCategory.aggregate({
    where: { storeId, ...LIVE },
    _max: { position: true },
  });
  return last._max.position ? last._max.position + 1 : 0;
}
