/**
 * ق-322 — the moments a shopper hears about on his phone (owner's list, 2026-12-19):
 *
 *   · his order changed status — but not the change he made himself (his own cancel);
 *   · the store answered him in a conversation.
 *
 * A market shopper hears on the market app, a store's customer on that store's app; a market
 * order's customer row carries the shopper, so both are reached.
 */
import { dbForMarket, dbForStore } from "../../db/tenant-router.js";
import { ORDER_STATUS_LABELS_AR, orderStatusAr } from "../../services/order-status-labels.js";
import { deliver, TARGET, type PushMessage, type PushTarget } from "./deliver.js";
import { vapidKeys } from "./vapid.js";

/** «new» is the order he just placed; he knows. */
const ANNOUNCED = new Set(Object.keys(ORDER_STATUS_LABELS_AR).filter((code) => code !== "new"));

const toAll = (targets: PushTarget[], message: PushMessage) =>
  targets.map((target) => ({ target, message }));

/** Both kinds of browser a buyer may have said yes on, each with its own link. */
async function toBuyer(
  storeId: string,
  buyer: { customerId: string | null; shopperId: string | null },
  message: Omit<PushMessage, "url">,
  urls: { store: string; market: string }
) {
  if (buyer.customerId) {
    const db = await dbForStore(storeId);
    const targets = await db.pushSubscription.findMany({
      where: { storeId, customerId: buyer.customerId },
      select: TARGET,
    });
    await deliver(db, toAll(targets, { ...message, url: urls.store }));
  }
  if (buyer.shopperId) {
    const db = dbForMarket();
    const targets = await db.pushSubscription.findMany({
      where: { shopperId: buyer.shopperId },
      select: TARGET,
    });
    await deliver(db, toAll(targets, { ...message, url: urls.market }));
  }
}

export async function pushOrderStatus(event: {
  storeId: string;
  orderId: string;
  to: string;
  actorKind: string;
}) {
  if (!vapidKeys() || !ANNOUNCED.has(event.to) || event.actorKind === "customer") return;
  const db = await dbForStore(event.storeId);
  const order = await db.storeOrder.findFirst({
    where: { id: event.orderId, storeId: event.storeId },
    select: {
      orderNumber: true,
      fulfilment: true,
      customer: { select: { id: true, shopperId: true } },
      store: { select: { name: true, slug: true } },
    },
  });
  if (!order?.customer) return;
  const id = encodeURIComponent(event.orderId);
  await toBuyer(
    event.storeId,
    { customerId: order.customer.id, shopperId: order.customer.shopperId },
    {
      title: order.store.name,
      body: `طلبك ${order.orderNumber}: ${orderStatusAr(event.to, order.fulfilment === "pickup")}`,
      tag: `order-${event.orderId}`,
    },
    {
      store: `/store/${encodeURIComponent(order.store.slug)}/account/orders/${id}`,
      market: `/market/orders/${id}`,
    }
  );
}

/** The event names who the conversation is with: the messaging tables stay behind their door. */
export async function pushStoreReply(event: {
  storeId: string;
  conversationId: string;
  shopperId: string | null;
  customerId: string | null;
}) {
  if (!vapidKeys()) return;
  const db = await dbForStore(event.storeId);
  const store = await db.store.findUnique({
    where: { id: event.storeId },
    select: { name: true, slug: true },
  });
  if (!store) return;
  await toBuyer(
    event.storeId,
    { customerId: event.customerId, shopperId: event.shopperId },
    {
      title: store.name,
      body: "ردّ المتجر على رسالتك.",
      tag: `conversation-${event.conversationId}`,
    },
    {
      store: `/store/${encodeURIComponent(store.slug)}/account/messages`,
      market: `/market/messages/${encodeURIComponent(event.conversationId)}`,
    }
  );
}
