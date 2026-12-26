/**
 * ق-536 — the products the merchant puts first: up to ten, in his order. They open the front page
 * and the plain list of the store; a search and any other order keep their own.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import { LIVE } from "./soft-delete/constants.js";

export const MAX_PINNED = 10;

const FIRST_TEN = {
  orderBy: [{ pinPosition: "asc" }, { id: "asc" }],
  take: MAX_PINNED,
} satisfies Prisma.ProductFindManyArgs;

export async function listPinned(storeId: string) {
  const db = await dbForStore(storeId);
  const products = await db.product.findMany({
    where: { storeId, ...LIVE, pinPosition: { not: null } },
    select: { id: true, name: true, isActive: true },
    ...FIRST_TEN,
  });
  return { products };
}

/** Those a shopper may see, in the merchant's order. */
export async function pinnedIds(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.product.findMany({
    where: { storeId, ...LIVE, isActive: true, pinPosition: { not: null } },
    select: { id: true },
    ...FIRST_TEN,
  });
  return rows.map((row) => row.id);
}

/** Replaces what is pinned with `productIds`, in that order; none unpins all. */
export async function setPinned(storeId: string, productIds: string[]) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    // The store row is the lock: two tabs saving at once leave one list, not a mix of both.
    await tx.$queryRaw`SELECT id FROM stores WHERE id = ${storeId}::uuid FOR UPDATE`;
    const owned = await tx.product.count({ where: { storeId, id: { in: productIds }, ...LIVE } });
    if (owned !== productIds.length)
      throw new HttpError(
        422,
        "PINNED_PRODUCT_NOT_FOUND",
        "أحد المنتجات المختارة ليس من منتجات متجرك أو حُذف. حدّث الصفحة واختر من جديد."
      );
    await tx.product.updateMany({
      where: { storeId, pinPosition: { not: null }, id: { notIn: productIds } },
      data: { pinPosition: null },
    });
    for (const [index, id] of Array.from(productIds.entries()))
      await tx.product.updateMany({
        where: { id, storeId, ...LIVE },
        data: { pinPosition: index + 1 },
      });
  });
  return listPinned(storeId);
}
