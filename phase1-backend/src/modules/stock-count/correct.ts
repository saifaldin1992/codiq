/**
 * ق-534 — the correction, once he agrees: the DIFFERENCE is added to the stock of now, so what was
 * sold after a line was counted stays sold. A line whose stock would go under what open orders
 * hold is left as it is and reported; the rest is corrected. What was not counted is not touched.
 */
import { Prisma } from "@prisma/client";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { enqueueLowStockIfCrossed } from "../../notifications/notification-outbox.service.js";
import type { StockActor } from "../../services/variant-inventory.js";
import { countView, holdOpenCount } from "./service.js";

const ENOUGH_FOR_A_WHOLE_STORE = { timeout: 60_000, maxWait: 10_000 };

const differing = (countId: string) =>
  Prisma.sql`l.count_id = ${countId}::uuid AND l.counted <> l.on_shelf`;

async function correct(tx: Prisma.TransactionClient, countId: string, by: StockActor) {
  // In one order, so two writers of the same options wait for each other instead of locking up.
  await tx.$queryRaw(Prisma.sql`
    SELECT v.id FROM product_variants v JOIN stock_count_lines l ON l.variant_id = v.id
    WHERE ${differing(countId)} AND v.deleted_at IS NULL ORDER BY v.id FOR UPDATE OF v`);
  return tx.$queryRaw<{ variantId: string; delta: number }[]>(Prisma.sql`
    WITH due AS (
      SELECT l.id, v.id AS variant_id, l.counted - l.on_shelf AS delta, l.reason
      FROM stock_count_lines l JOIN product_variants v ON v.id = l.variant_id
      WHERE ${differing(countId)} AND v.deleted_at IS NULL AND (l.counted > l.on_shelf
        OR v.stock_quantity + l.counted - l.on_shelf >= COALESCE((
          SELECT SUM(r.quantity) FROM inventory_reservations r
          WHERE r.variant_id = v.id AND r.status = 'active'), 0))
    ), moved AS (
      UPDATE product_variants v
      SET stock_quantity = v.stock_quantity + due.delta, updated_at = now()
      FROM due WHERE v.id = due.variant_id AND v.deleted_at IS NULL
      RETURNING v.id, v.store_id, v.product_id, due.delta, due.reason
    ), marked AS (
      UPDATE stock_count_lines l SET corrected = true FROM due WHERE l.id = due.id
    ), written AS (
      INSERT INTO inventory_movements
        (store_id, product_id, variant_id, delta, reason, actor_kind, actor_id)
      SELECT store_id, product_id, id, delta, 'stock_count_' || reason, ${by.kind}, ${by.id}::uuid
      FROM moved
    )
    SELECT id::text AS "variantId", delta FROM moved`);
}

export async function finishCount(storeId: string, countId: string, by: StockActor) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    await holdOpenCount(tx, storeId, countId, true);
    const moved = await correct(tx, countId, by);
    for (const { variantId, delta } of moved)
      await enqueueLowStockIfCrossed(tx, { storeId, variantId, taken: -delta });
    await tx.stockCount.update({
      where: { id: countId },
      data: { status: "done", endedAt: new Date() },
    });
  }, ENOUGH_FOR_A_WHOLE_STORE);
  return countView(storeId, countId);
}
