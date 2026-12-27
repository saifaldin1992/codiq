/**
 * ق-550 — the card payment of an order placed in a merchant's own store: the same gateway, notice,
 * window and refund as the market's, with no market account behind it. The payment's own id opens
 * its page, as a guest has nothing else to show; the page names the order, never the person.
 */
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { openCardSession } from "./payments/card.js";
import { sweepSoon } from "./payments/options.js";

type Store = { id: string; slug: string };
type Order = {
  id: string;
  totalIqd: number;
  orderNumber: string;
  version: number;
  status: string;
  paymentMethodCode: string;
  paymentStatus: string;
};

/** What the checkout's answer adds for an order to be paid by card: where he pays it. */
export async function cardPaymentOf(store: Store, order: Order) {
  if (order.paymentMethodCode !== "card") return {};
  // A repeated press on an order that ended, or is paid already, opens nothing.
  if (order.status !== "new" || order.paymentStatus !== "awaiting_payment") return {};
  sweepSoon();
  const payPath = (id: string) => `/store/${store.slug}/pay/${id}`;
  try {
    return { payment: await openCardSession({ ...order, storeId: store.id }, null, payPath) };
  } catch (error) {
    await giveCartBack(store.id, order.id);
    throw error;
  }
}

/**
 * The gateway refused and the order is cancelled: his cart is as it was before the press, and the
 * same press may be made again.
 */
async function giveCartBack(storeId: string, orderId: string) {
  const db = await dbForStoreWrite(storeId);
  await db
    .$transaction([
      db.checkoutRequest.deleteMany({
        where: { storeId, orderId, order: { status: "cancelled" } },
      }),
      db.shoppingCart.updateMany({
        where: { storeId, convertedOrderId: orderId, convertedOrder: { status: "cancelled" } },
        data: { status: "active", convertedOrderId: null, version: { decrement: 1 } },
      }),
    ])
    // He began another cart meanwhile: that one is his cart, and this one stays with its order.
    .catch((error: { code?: string }) => {
      if (error.code !== "P2002") throw error;
    });
}
