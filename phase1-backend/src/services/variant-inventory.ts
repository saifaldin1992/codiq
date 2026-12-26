import { HttpError } from "../auth/auth.errors.js";
import { dbForStoreWrite } from "../db/tenant-router.js";
import { enqueueLowStockIfCrossed } from "../notifications/notification-outbox.service.js";

/**
 * ق-243 — THE ONE DOOR STOCK MOVES THROUGH, AND WHY IT LOCKS THE ROW FIRST.
 *
 * `variant` was read by the caller OUTSIDE this transaction. Computing the
 * movement's delta from `variant.stockQuantity` — which is what this function
 * did — makes the trail lie whenever anything committed in between: a till
 * sale (`updateMany … decrement`), a COD completion, a return-inspection
 * restock. The absolute write still lands, but the delta beside it describes a
 * starting point that no longer existed, and Σ(movements) stops summing to the
 * stock — «phantom stock … undetectable until a physical count», in the words
 * of the reservation-expiry job's own header.
 *
 * So the TRUE current value is read inside the transaction with `FOR UPDATE`.
 * The lock serialises this write against every concurrent decrement (they take
 * row locks too), and the delta is computed from a number that is provably the
 * one the update overwrote. That alone makes the trail honest.
 *
 * `expectedStockQuantity` is the other half — the everyday case, with no race
 * at all: a merchant's tab opened an hour ago says 10, the till sold 3 since,
 * and he saves «12» meaning «two more than I saw». With the expectation the
 * server can tell him the screen is stale (409 STOCK_CHANGED) instead of
 * silently setting 12 over a true 7. Without it — a physical count — the write
 * is absolute by design, and the delta is still true.
 */
/**
 * A seam for the race, and nothing else. The defect this function closes lives
 * in the gap between the caller's pre-transaction read and the row lock below;
 * a test cannot land a concurrent decrement in that gap by timing, so it lands
 * one HERE. Production never sets it — the same shape as `runPass` on the outbox
 * worker and `exit` on graceful shutdown: one nullable hook, proven by a suite
 * that fails when the read below is replaced with the stale one.
 */
export const inventoryWriteHooks: { beforeLock: null | (() => Promise<void>) } = {
  beforeLock: null,
};

/** Who changed it: the merchant himself, or one of his staff. */
export type StockActor = { kind: "merchant" | "staff"; id: string };
type StockWrite = {
  stockQuantity: number;
  reason: string;
  expectedStockQuantity?: number;
  by?: StockActor;
};

/** ق-533: pieces promised to open orders stay on the shelf; raising the number is allowed. */
function refuseUnderReserved(target: number, current: number, reserved: number) {
  if (target < current && target < reserved)
    throw new HttpError(
      409,
      "STOCK_RESERVED",
      `منها ${reserved} محجوزة لطلبات لم تكتمل، فلا ينزل العدد عن ذلك.`
    );
}

export async function applyVariantInventory(
  storeId: string,
  productId: string,
  variant: { id: string },
  write: StockWrite
) {
  const { stockQuantity, reason, expectedStockQuantity, by } = write;
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(async (tx) => {
    if (inventoryWriteHooks.beforeLock) await inventoryWriteHooks.beforeLock();
    const locked = await tx.$queryRaw<
      Array<{ stock_quantity: number; digital_kind: string | null; reserved: number }>
    >`
      SELECT v.stock_quantity, p.digital_kind,
             COALESCE((SELECT SUM(r.quantity) FROM inventory_reservations r
                WHERE r.variant_id = v.id AND r.status = 'active'), 0)::int AS reserved
        FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE v.id = ${variant.id}::uuid AND v.store_id = ${storeId}::uuid AND v.deleted_at IS NULL
         FOR UPDATE OF v`;
    const current = locked[0]?.stock_quantity;
    if (current === undefined)
      throw new HttpError(404, "RESOURCE_NOT_FOUND", "خيار المنتج غير موجود في هذا المتجر.");
    // ق-426: a codes product has as much as it has codes, and no number typed changes that.
    if (locked[0].digital_kind === "codes" && stockQuantity !== current)
      throw new HttpError(
        422,
        "STOCK_IS_ITS_CODES",
        "مخزون هذا المنتج هو رموزه: أضف رموزاً أو احذف منها."
      );
    if (expectedStockQuantity !== undefined && expectedStockQuantity !== current) {
      throw new HttpError(
        409,
        "STOCK_CHANGED",
        `تغيّر المخزون منذ فتح الشاشة: كان ${expectedStockQuantity} وصار ${current}. حدّث الشاشة ثم أعد المحاولة.`
      );
    }
    refuseUnderReserved(stockQuantity, current, locked[0].reserved);
    const updated = await tx.productVariant.update({
      where: { id: variant.id },
      data: { stockQuantity },
      include: { product: { select: { name: true } } },
    });
    if (stockQuantity !== current) {
      // ق-534: a number typed by hand undoes what an open count wrote: count it again.
      await tx.stockCountLine.updateMany({
        where: { variantId: variant.id, count: { status: "open" } },
        data: { counted: null, onShelf: null },
      });
      await tx.inventoryMovement.create({
        data: {
          ...{ storeId, productId, variantId: variant.id, delta: stockQuantity - current, reason },
          ...(by ? { actorKind: by.kind, actorId: by.id } : {}),
        },
      });
      await enqueueLowStockIfCrossed(tx, {
        storeId,
        variantId: variant.id,
        taken: current - stockQuantity,
      });
    }
    return updated;
  });
}
