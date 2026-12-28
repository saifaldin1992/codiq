/** ق-558: categories count against the plan, across the merchant's stores as products do. */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { assertWithinPlanLimit } from "./usage.js";

type Tx = Prisma.TransactionClient;

async function assertRoomForCategories(tx: Tx, storeId: string, added = 1, action?: string) {
  if (added === 0) return;
  const { merchantId } = await tx.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  await assertWithinPlanLimit(tx, merchantId, "max_categories", added, action);
}

/** ق-558, §8.9: the whole file's products and categories, asked once before any is written. */
export async function assertRoomForImport(
  tx: Tx,
  storeId: string,
  added: { products: number; categories: number }
) {
  const store = await tx.store.findUnique({ where: { id: storeId }, select: { merchantId: true } });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  await assertWithinPlanLimit(tx, store.merchantId, "max_products", added.products);
  await assertRoomForCategories(tx, storeId, added.categories);
}

/** One more category, written where its room was checked. */
export const inCategoryRoom = <T>(storeId: string, create: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(async (tx) => {
    await assertRoomForCategories(tx, storeId);
    return create(tx);
  });

export const assertRoomToRestoreCategory = (tx: Tx, storeId: string) =>
  assertRoomForCategories(tx, storeId, 1, "أو احذف تصنيفاً آخر لاستعادة هذا التصنيف");
