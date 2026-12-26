/**
 * ق-534 — a stock count: one open at a time in a store, of all of it or one category with its
 * branches. Its lines are written when it starts. Goods with no shelf are not in it.
 */
import { Prisma } from "@prisma/client";
import type { StockCountTotals, StockCountView } from "../../../../shared/merchant/stock-count.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";

const gone = () => new HttpError(404, "RESOURCE_NOT_FOUND", "هذا الجرد غير موجود.");

export async function startCount(storeId: string, categoryId: string | null) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    const category = categoryId
      ? await tx.productCategory.findFirst({ where: { id: categoryId, storeId, deletedAt: null } })
      : null;
    if (categoryId && !category)
      throw new HttpError(404, "RESOURCE_NOT_FOUND", "هذا القسم لم يعد موجوداً.");
    const [made] = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
      INSERT INTO stock_counts (store_id, category_id, category_name)
      VALUES (${storeId}::uuid, ${categoryId}::uuid, ${category?.name ?? null})
      ON CONFLICT (store_id) WHERE status = 'open' DO NOTHING RETURNING id::text`);
    if (!made)
      throw new HttpError(409, "COUNT_ALREADY_OPEN", "يوجد جرد مفتوح. أكمله أو ألغِه أولاً.");
    const lines = await tx.$executeRaw(Prisma.sql`
      WITH RECURSIVE branch AS (
        SELECT id FROM product_categories WHERE id = ${categoryId}::uuid
        UNION SELECT c.id FROM product_categories c JOIN branch b ON c.parent_category_id = b.id
      )
      INSERT INTO stock_count_lines (count_id, variant_id, place)
      SELECT ${made.id}::uuid, v.id,
             row_number() OVER (ORDER BY c.name NULLS LAST, p.name, p.id, v.position, v.id)
      FROM products p
      JOIN product_variants v ON v.product_id = p.id AND v.deleted_at IS NULL
      LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.store_id = ${storeId}::uuid AND p.deleted_at IS NULL AND p.digital_kind IS NULL
        AND (${categoryId}::uuid IS NULL OR p.category_id IN (SELECT id FROM branch))`);
    if (!lines)
      throw new HttpError(422, "NOTHING_TO_COUNT", "لا يوجد منتج يُعدّ هنا. اختر قسماً آخر.");
  });
  return currentCount(storeId);
}

async function totalsOf(storeId: string, countId: string) {
  const db = await dbForStore(storeId);
  const [totals] = await db.$queryRaw<StockCountTotals[]>(Prisma.sql`
    SELECT count(*)::int AS lines, count(counted)::int AS counted,
           (count(*) FILTER (WHERE counted = on_shelf))::int AS matched,
           (count(*) FILTER (WHERE counted <> on_shelf))::int AS different,
           (count(*) FILTER (WHERE counted <> on_shelf AND NOT corrected))::int AS "left",
           COALESCE(SUM(GREATEST(on_shelf - counted, 0)), 0)::int AS missing,
           COALESCE(SUM(GREATEST(counted - on_shelf, 0)), 0)::int AS extra
    FROM stock_count_lines WHERE count_id = ${countId}::uuid`);
  return totals;
}

/** The count as it stands. */
export async function countView(storeId: string, id: string): Promise<StockCountView> {
  const db = await dbForStore(storeId);
  const row = await db.stockCount.findFirst({ where: { id, storeId } });
  if (!row) throw gone();
  return {
    id: row.id,
    categoryName: row.categoryName,
    status: row.status as StockCountView["status"],
    startedAt: row.startedAt.toISOString(),
    ...(await totalsOf(storeId, id)),
  };
}

/** The open count; null when there is none. */
export async function currentCount(storeId: string) {
  const db = await dbForStore(storeId);
  const open = await db.stockCount.findFirst({ where: { storeId, status: "open" } });
  return open ? countView(storeId, open.id) : null;
}

/** An open count of this store, held until the transaction ends; another state is refused. */
export async function holdOpenCount(
  tx: Prisma.TransactionClient,
  storeId: string,
  countId: string,
  whole = false
) {
  const lock = whole ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`;
  const [row] = await tx.$queryRaw<{ status: string }[]>(Prisma.sql`
    SELECT status FROM stock_counts WHERE id = ${countId}::uuid AND store_id = ${storeId}::uuid
    ${lock}`);
  if (!row) throw gone();
  if (row.status !== "open")
    throw new HttpError(409, "COUNT_ALREADY_ENDED", "انتهى هذا الجرد من جهاز آخر. حدّث الشاشة.");
}

/** Nothing counted in it is written anywhere. */
export async function cancelCount(storeId: string, countId: string) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    await holdOpenCount(tx, storeId, countId, true);
    await tx.stockCount.update({
      where: { id: countId },
      data: { status: "cancelled", endedAt: new Date() },
    });
  });
}
