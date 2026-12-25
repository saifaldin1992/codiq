/**
 * ق-505 — «احذف بياناتي» from a shopper with no account to sign in to. An order's number and the
 * phone it was placed with say whose data it is; both are on the parcel, so the merchant has the
 * last word. One request stays open for a customer however many times he asks.
 */
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { foundWithin, type OrderTrackingQuery } from "../../services/order-tracking.service.js";

/** The merchant sees this many at once; answering them brings the rest. */
const SHOWN = 100;

/** The buyer asks for himself: the phone is the customer's own, not another recipient's. */
export async function askToBeErased(storeId: string, query: OrderTrackingQuery) {
  const db = await dbForStoreWrite(storeId);
  const customer = await foundWithin(storeId, query, (phone) =>
    db.customer.findFirst({
      where: {
        storeId,
        phoneNormalized: phone,
        erasedAt: null,
        orders: { some: { orderNumber: query.orderNumber } },
      },
      select: { id: true },
    })
  );
  await db.$executeRaw`
    INSERT INTO customer_erasure_requests (store_id, customer_id)
    VALUES (${storeId}::uuid, ${customer.id}::uuid)
    ON CONFLICT (customer_id) WHERE closed_at IS NULL DO NOTHING`;
}

export async function erasureRequests(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.customerErasureRequest.findMany({
    where: { storeId, closedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: SHOWN,
    select: {
      id: true,
      createdAt: true,
      customer: {
        select: { id: true, fullName: true, phone: true, _count: { select: { orders: true } } },
      },
    },
  });
  return rows.map(({ customer: { _count, ...customer }, ...request }) => ({
    ...request,
    customer: { ...customer, ordersCount: _count.orders },
  }));
}

/** Closed without deleting anybody: he did not ask, or he took it back. */
export async function declineErasure(storeId: string, id: string) {
  const db = await dbForStoreWrite(storeId);
  const { count } = await db.customerErasureRequest.updateMany({
    where: { id, storeId, closedAt: null },
    data: { outcome: "declined", closedAt: new Date() },
  });
  if (!count) throw new HttpError(404, "RESOURCE_NOT_FOUND", "هذا الطلب أُجيب أو غير موجود.");
}
