/**
 * ق-566 — «طلب جديد» on the merchant's phone, with the store closed on every screen of his. An
 * order a buyer placed is news; one he typed himself, an exchange he approved and a sale at his
 * till are not. The mail goes beside it always: it is written with the order (enqueueOrderCreated).
 */
import { dbForMarket, dbForStore } from "../../db/tenant-router.js";
import { deliver, TARGET } from "./deliver.js";
import { vapidKeys } from "./vapid.js";

export async function pushNewOrder(event: {
  storeId: string;
  orderId: string;
  orderNumber: string;
  source: string;
}) {
  if (!vapidKeys() || event.source !== "storefront") return;
  const store = await (
    await dbForStore(event.storeId)
  ).store.findUnique({
    where: { id: event.storeId },
    select: { name: true, slug: true, merchantId: true },
  });
  if (!store) return;
  const db = dbForMarket();
  const targets = await db.pushSubscription.findMany({
    where: { merchantId: store.merchantId },
    select: TARGET,
  });
  const orders = `/merchant/stores/${encodeURIComponent(store.slug)}/dashboard/orders`;
  const message = {
    title: store.name,
    body: `طلب جديد رقم ${event.orderNumber}`,
    url: `${orders}/${encodeURIComponent(event.orderId)}`,
    tag: `new-order-${event.orderId}`,
  };
  await deliver(
    db,
    targets.map((target) => ({ target, message })),
    "high"
  );
}
