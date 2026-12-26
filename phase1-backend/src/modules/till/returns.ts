/**
 * ق-522 — pieces of a receipt come back at the till. The amount is worked out here again and must
 * be the one the cashier saw; the return the till sends twice is one; the last piece closes the
 * receipt through the same transition the orders page uses.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import type { StoreActor } from "../../auth/staff-permissions.js";
import {
  announceOrderTransition,
  transitionOrderStatus,
} from "../../services/order-lifecycle.service.js";
import { lockPosSale, owedFor, recordPosReturn } from "../../services/pos-returns.service.js";
import type { TillReturn } from "./schema.js";

const changed = () =>
  new HttpError(
    409,
    "RETURN_CHANGED",
    "تغيّر هذا الوصل بعد أن فتحته: أُرجعت منه قطع أو أُغلق. افتحه من جديد."
  );

async function assertDevice(storeId: string, deviceId: string) {
  const db = await dbForStoreWrite(storeId);
  const device = await db.posDevice.findFirst({ where: { id: deviceId, storeId } });
  if (!device) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الجهاز غير موجود في هذا المتجر.");
  if (device.revokedAt)
    throw new HttpError(403, "DEVICE_REVOKED", "هذا الجهاز أُلغي ربطه. اربطه من جديد ثم أرجِع.");
}

export async function returnAtTill(storeId: string, actor: StoreActor, wanted: TillReturn) {
  const { returnId, deviceId, orderId, reason, lines: pieces } = wanted;
  await assertDevice(storeId, deviceId);
  const db = await dbForStoreWrite(storeId);
  const by = { kind: actor.kind, id: actor.id };
  const { row, replayed, closed } = await db.$transaction(async (tx) => {
    const sale = await lockPosSale(tx, storeId, orderId);
    if (!sale) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الوصل غير موجود في هذا المتجر.");
    const before = await tx.posReturn.findUnique({
      where: { storeId_returnId: { storeId, returnId } },
    });
    if (before?.orderId === orderId) return { row: before, replayed: true, closed: null };
    const known = pieces.every((piece) => sale.lines.some((line) => line.id === piece.itemId));
    const { refund, tooMany, whole } = owedFor(sale, pieces);
    if (before || !known || tooMany || sale.status !== "completed") throw changed();
    if (refund !== wanted.refundIqd) throw changed();
    const made = await recordPosReturn(tx, storeId, sale, {
      ...{ returnId, deviceId, reason, refund, pieces, actor: by },
    });
    const move = { toStatus: "returned", expectedVersion: sale.version, returnReason: reason };
    const order = whole ? await transitionOrderStatus(storeId, by, orderId, move, tx) : null;
    return { row: made, replayed: false, closed: order };
  });
  if (closed) announceOrderTransition(storeId, by, closed, "completed");
  return { return: { id: row.id, refundIqd: row.refundIqd, at: row.createdAt }, replayed };
}
