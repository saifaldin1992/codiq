/**
 * ق-550 — an order to be paid by card whose payment was never opened: the process stopped between
 * the two. Nobody can pay it and no payment expires over it, so it is cancelled on the same clock,
 * and what it held goes back on the shelf.
 */
import { dbForMarket } from "../../../db/tenant-router.js";
import { cancelUnpaidOrder } from "./cancel-unpaid.js";

export async function cancelUnopened(placedBefore: Date) {
  const orders = await dbForMarket().storeOrder.findMany({
    where: {
      status: "new",
      paymentStatus: "awaiting_payment",
      paymentMethodCode: { in: ["card", "market_card"] },
      createdAt: { lt: placedBefore },
      marketPayment: null,
    },
    select: { id: true, storeId: true, version: true },
    take: 100,
  });
  for (const order of orders)
    await cancelUnpaidOrder(order, order.id, "لم تُفتح صفحة الدفع الإلكترونيّ.");
}
