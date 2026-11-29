/**
 * Cancelling an order nobody paid for — when the money did not arrive, or will be handed back.
 *
 * Platform review 3: two callers cancelled with the version they held and swallowed the refusal.
 * A store that accepted the order meanwhile (a version bump) left it standing «paid» or
 * «instalments» while the partner refunded or the plan was abandoned — goods shipped unpaid.
 * One more attempt on the version the order has now; and if that fails too, an error-level line
 * the alert reads, never silence.
 */
import { prisma } from "../../../db/prisma.js";
import { logger } from "../../../logging/logger.js";
import { transitionOrderStatus } from "../../../services/order-lifecycle.service.js";

export async function cancelUnpaidOrder(
  order: { id: string; storeId: string; version: number },
  actorId: string,
  note: string
): Promise<boolean> {
  const cancel = (expectedVersion: number) =>
    transitionOrderStatus(order.storeId, { kind: "system", id: actorId }, order.id, {
      toStatus: "cancelled",
      expectedVersion,
      note,
    });
  try {
    await cancel(order.version);
    return true;
  } catch {
    const now = await prisma.storeOrder.findUnique({
      where: { id: order.id },
      select: { version: true, status: true },
    });
    if (now?.status === "cancelled") return true;
    try {
      if (now) {
        await cancel(now.version);
        return true;
      }
    } catch (error) {
      logger.error("payments.unpaid_order_left_standing", {
        orderId: order.id,
        reason: (error as Error).message,
      });
      return false;
    }
    logger.error("payments.unpaid_order_left_standing", { orderId: order.id, reason: "missing" });
    return false;
  }
}
