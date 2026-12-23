/**
 * ق-473 — «أكّد ويه الزبون»: the store asks the customer about an order before packing it, and
 * writes what came of it: said yes, did not answer, put it off. Every mark stays in the order's
 * record with who wrote it and when; the newest is the order's own. Nothing else reads it: the
 * statuses, the stock and the money do not move, and an order may be packed without one.
 */
import type { StoreActor } from "../../auth/staff-permissions.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import {
  ASKED_SOURCE,
  ASKED_STATUSES,
  type ContactMark,
} from "../../../../shared/orders/contact-marks.js";
import { UUID_PATTERN } from "../keyset-cursor.js";

/** The page shows the newest of them; a customer called more than this is a record of its own. */
const SHOWN = 50;

const waits = (order: { source: string; status: string }) =>
  order.source === ASKED_SOURCE && ASKED_STATUSES.includes(order.status);

/** For a page of the list: the mark of each order that waits for a word — `none` before one. */
export async function currentMarks(storeId: string, orderIds: string[]) {
  if (!orderIds.length) return new Map<string, string>();
  const db = await dbForStore(storeId);
  const rows = await db.storeOrder.findMany({
    where: {
      storeId,
      id: { in: orderIds },
      source: ASKED_SOURCE,
      status: { in: [...ASKED_STATUSES] },
    },
    select: { id: true, contactMarks: { where: { isCurrent: true }, select: { mark: true } } },
  });
  return new Map(rows.map((row) => [row.id, row.contactMarks[0]?.mark ?? "none"]));
}

/** For the order's page: whether it waits for a word, and its record, oldest first. */
export async function contactOf(
  storeId: string,
  order: { id: string; source: string; status: string }
) {
  const db = await dbForStore(storeId);
  const marks = await db.orderContactMark.findMany({
    where: { storeId, orderId: order.id },
    select: { id: true, mark: true, actorKind: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: SHOWN,
  });
  return { waits: waits(order), marks: marks.reverse() };
}

export async function markContact(
  storeId: string,
  actor: StoreActor,
  orderId: string,
  mark: ContactMark
) {
  const missing = () => new HttpError(404, "RESOURCE_NOT_FOUND", "الطلب غير موجود في هذا المتجر.");
  if (!UUID_PATTERN.test(orderId)) throw missing();
  const db = await dbForStoreWrite(storeId);
  const order = await db.$transaction(async (tx) => {
    // Two employees may be asking at once: the second waits, and its mark is the newest.
    const [row] = await tx.$queryRaw<{ id: string; source: string; status: string }[]>`
      SELECT id, source, status FROM store_orders
       WHERE id = ${orderId}::uuid AND store_id = ${storeId}::uuid FOR UPDATE`;
    if (!row) throw missing();
    if (!waits(row))
      throw new HttpError(
        409,
        "ORDER_CONTACT_CLOSED",
        "يُسجَّل التأكيد لطلب أرسله الزبون ولم يبدأ تجهيزه بعد."
      );
    const current = { storeId, orderId, isCurrent: true };
    const said = await tx.orderContactMark.findFirst({
      where: current,
      select: { mark: true },
    });
    // A second «ما رد» is a second call; a second «أكّد» says nothing new.
    if (mark === "confirmed" && said?.mark === mark) return row;
    await tx.orderContactMark.updateMany({ where: current, data: { isCurrent: false } });
    await tx.orderContactMark.create({
      data: { storeId, orderId, mark, actorKind: actor.kind, actorId: actor.id },
    });
    return row;
  });
  return contactOf(storeId, order);
}
