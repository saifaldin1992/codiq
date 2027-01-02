/**
 * Market payments — card. Split verbatim from payments.service.ts (review batch 2, ت-٨);
 * payments.service.ts re-exports what it always exported.
 */
import { randomUUID } from "node:crypto";
import { cardGateway } from "../providers.js";
import { HttpError } from "../../../auth/auth.errors.js";
import { prisma } from "../../../db/prisma.js";
import { dbForMarket } from "../../../db/tenant-router.js";
import { cancelUnpaidOrder } from "./cancel-unpaid.js";
import { logger } from "../../../logging/logger.js";
import { transitionOrderStatus } from "../../../services/order-lifecycle.service.js";
import { event } from "./events.js";
import { owedToLender } from "./lender-sync.js";
import { cancelUnopened } from "./unopened.js";
import { deliverOwed } from "../../../services/digital-delivery.js";

export const CARD_WINDOW_MS = 30 * 60 * 1000;

// ── card ─────────────────────────────────────────────────────────────────────

/**
 * Right after a card order is placed: a session with the gateway. A gateway that refuses cancels
 * the order. Two presses at once open one payment, and both answer with it (ق-432). An order of a
 * merchant's own store has no market shopper, and a page of its own to be paid from (ق-550).
 */
export async function openCardSession(
  order: { id: string; storeId: string; totalIqd: number; orderNumber: string; version: number },
  shopperId: string | null,
  payPath = (paymentId: string) => `/market/pay/${paymentId}`
) {
  const gateway = cardGateway();
  if (!gateway)
    throw new HttpError(422, "PAYMENT_METHOD_NOT_SUPPORTED", "الدفع الإلكترونيّ غير متاح الآن.");
  // One row per order, written before the gateway is asked: whoever writes it asks.
  const id = randomUUID();
  const { count: mine } = await dbForMarket().marketPayment.createMany({
    data: {
      id,
      shopperId,
      storeId: order.storeId,
      orderId: order.id,
      method: "card",
      provider: gateway.id,
      status: "pending",
      amountIqd: order.totalIqd,
      expiresAt: new Date(Date.now() + CARD_WINDOW_MS),
    },
    skipDuplicates: true,
  });
  const { id: paymentId } = await dbForMarket().marketPayment.findUniqueOrThrow({
    where: { orderId: order.id },
    select: { id: true },
  });
  if (!mine) return { paymentId, redirectUrl: payPath(paymentId) };
  try {
    const session = await gateway.createSession({
      paymentId: id,
      amountIqd: order.totalIqd,
      description: `طلب ${order.orderNumber}`,
      payPath: payPath(id),
    });
    await dbForMarket().marketPayment.update({
      where: { id },
      data: { providerRef: session.providerRef },
    });
    await event(id, "session_opened", { amountIqd: order.totalIqd });
    return { paymentId: id, redirectUrl: session.redirectUrl };
  } catch (error) {
    logger.warn("payments.session_failed", { orderId: order.id, reason: (error as Error).message });
    await dbForMarket().marketPayment.update({ where: { id }, data: { status: "cancelled" } });
    await cancelUnpaidOrder(order, order.id, "تعذّر فتح جلسة الدفع الإلكترونيّ.");
    throw new HttpError(
      502,
      "PAYMENT_PROVIDER_UNAVAILABLE",
      "تعذّر الوصول إلى بوابة الدفع — لم يُحتسب أيّ مبلغ وأُلغي الطلب. جرّب مرّة أخرى أو ادفع نقداً."
    );
  }
}

/**
 * The gateway's notification. Verified by its signature, applied once per
 * notification id, and only if it matches the session's amount.
 */
export async function handleCardNotification(rawBody: Buffer, signature: string | undefined) {
  const gateway = cardGateway();
  if (!gateway) throw new HttpError(404, "PAYMENTS_OFF", "الدفع الإلكترونيّ غير مفعّل.");
  const note = gateway.verifyNotification(rawBody, signature);
  if (!note) {
    logger.warn("security.refused", { reason: "payment_notification_signature" });
    throw new HttpError(401, "PAYMENT_SIGNATURE_INVALID", "توقيع الإشعار غير صحيح.");
  }
  const payment = await prisma.marketPayment.findUnique({
    where: { provider_providerRef: { provider: gateway.id, providerRef: note.providerRef } },
    include: { order: { select: { id: true, storeId: true, version: true, status: true } } },
  });
  if (!payment || !payment.order)
    throw new HttpError(404, "PAYMENT_NOT_FOUND", "لا توجد جلسة دفع بهذا المرجع.");
  const seen = await prisma.marketPaymentEvent.findUnique({
    where: { paymentId_providerEventId: { paymentId: payment.id, providerEventId: note.eventId } },
    select: { id: true },
  });
  if (seen) return { ok: true, duplicate: true, status: payment.status };
  if (note.type === "payment.succeeded" && note.amountIqd !== payment.amountIqd) {
    await event(payment.id, "amount_mismatch", {
      providerEventId: note.eventId,
      amountIqd: note.amountIqd,
    });
    logger.warn("security.refused", { reason: "payment_amount_mismatch", paymentId: payment.id });
    throw new HttpError(422, "PAYMENT_AMOUNT_MISMATCH", "المبلغ في الإشعار لا يطابق الطلب.");
  }
  if (note.type === "payment.failed") {
    await event(payment.id, "provider_failed", { providerEventId: note.eventId });
    if (payment.status === "pending")
      await prisma.marketPayment.update({ where: { id: payment.id }, data: { status: "failed" } });
    return { ok: true, status: "failed" };
  }
  // Succeeded. Late — after the window closed, or after the order was cancelled while he was
  // paying — the money still arrived: take it, then give it back. (Review 2026-11-21: «expired»
  // and «cancelled» were not claimable, so a late payment was neither recorded nor refunded.)
  const claimed = await prisma.marketPayment.updateMany({
    where: { id: payment.id, status: { in: ["pending", "failed", "expired", "cancelled"] } },
    data: { status: "paid", paidAt: new Date() },
  });
  await event(payment.id, "provider_paid", {
    providerEventId: note.eventId,
    amountIqd: note.amountIqd,
  });
  if (claimed.count === 1) {
    const order = await prisma.storeOrder.findUniqueOrThrow({
      where: { id: payment.order.id },
      select: { status: true },
    });
    if (
      order.status === "cancelled" ||
      order.status === "rejected" ||
      payment.status === "expired" ||
      payment.status === "cancelled"
    ) {
      await refundCard(payment.id, "وصل الدفع بعد إلغاء الطلب.");
      return { ok: true, status: "refunded" };
    }
    const paidOrder = payment.order;
    await prisma.$transaction(async (tx) => {
      const paid = await tx.storeOrder.updateMany({
        where: { id: paidOrder.id, paymentStatus: "awaiting_payment" },
        data: { paymentStatus: "paid" },
      });
      // Digital products are handed over the moment the card pays.
      if (paid.count === 1) await deliverOwed(tx, paidOrder.storeId, paidOrder.id);
    });
  }
  return { ok: true, status: "paid" };
}

export async function refundCard(paymentId: string, reason: string) {
  const payment = await prisma.marketPayment.findUniqueOrThrow({ where: { id: paymentId } });
  if (payment.status !== "paid" || !payment.providerRef) return;
  const gateway = cardGateway();
  if (!gateway) return;
  // Claimed BEFORE the gateway is asked: a cancellation and a late notice arriving together
  // each read «paid» and each refunded it (review batch 2, م-٥). Released if the gateway fails.
  const claimed = await prisma.marketPayment.updateMany({
    where: { id: payment.id, status: "paid" },
    data: { status: "refunded", refundedIqd: payment.amountIqd },
  });
  if (claimed.count !== 1) return;
  const remaining = payment.amountIqd - payment.refundedIqd;
  const { refundRef } = await gateway
    .refund({ providerRef: payment.providerRef, amountIqd: remaining })
    .catch(async (error: Error) => {
      await prisma.marketPayment.update({
        where: { id: payment.id },
        data: { status: "paid", refundedIqd: payment.refundedIqd },
      });
      throw error;
    });
  await event(payment.id, "refunded", { amountIqd: remaining, detail: { refundRef, reason } });
  if (payment.orderId)
    await prisma.storeOrder.update({
      where: { id: payment.orderId },
      data: { paymentStatus: "refunded" },
    });
}

/**
 * Card sessions past their window: the order is cancelled (its stock returns) and the session
 * expired.
 */
export async function expireStalePayments(now = new Date()) {
  const stale = await prisma.marketPayment.findMany({
    where: { method: "card", status: { in: ["pending", "failed"] }, expiresAt: { lt: now } },
    take: 100,
    include: { order: { select: { id: true, storeId: true, version: true, status: true } } },
  });
  for (const payment of stale) {
    const claimed = await prisma.marketPayment.updateMany({
      where: { id: payment.id, status: payment.status },
      data: { status: "expired" },
    });
    if (claimed.count !== 1) continue;
    await event(payment.id, "expired");
    if (payment.order && payment.order.status === "new") {
      await transitionOrderStatus(
        payment.order.storeId,
        { kind: "system", id: payment.id },
        payment.order.id,
        {
          toStatus: "cancelled",
          expectedVersion: payment.order.version,
          note: "لم يكتمل الدفع الإلكترونيّ خلال 30 دقيقة.",
        }
      ).catch(async (error: Error) => {
        logger.warn("payments.expire_cancel_failed", {
          paymentId: payment.id,
          reason: error.message,
        });
        // Not cancelled, so not expired: the sweep only picks «pending» and «failed», and an
        // expired payment over a live order held its stock for good (review batch 2, م-٦).
        await prisma.marketPayment.updateMany({
          where: { id: payment.id, status: "expired" },
          data: { status: payment.status },
        });
      });
    }
  }
  await cancelUnopened(new Date(now.valueOf() - CARD_WINDOW_MS));
  await retryOwedRefunds();
  // Plans whose code was never entered lapse here, and the lender sweep tells the lender (ق-411).
  await prisma.marketPayment.updateMany({
    where: { method: "instalments", status: "code_sent", expiresAt: { lt: now } },
    data: { status: "expired", ...owedToLender(now) },
  });
  return stale.length;
}

/**
 * A refund the gateway refused (it was down) is still owed: the order is gone, the money is not
 * back, and the order event that asked for it does not come again. Every sweep tries once more;
 * the claim in refundCard keeps it to one refund (review batch 2, م-٩).
 */
async function retryOwedRefunds() {
  const owed = await prisma.marketPayment.findMany({
    where: {
      method: "card",
      status: "paid",
      order: { status: { in: ["cancelled", "rejected", "returned"] } },
    },
    take: 100,
    select: { id: true, order: { select: { status: true } } },
  });
  for (const payment of owed)
    await refundCard(
      payment.id,
      payment.order?.status === "returned" ? "أُرجع الطلب." : "أُلغي الطلب."
    ).catch((error: Error) =>
      logger.warn("payments.refund_retry_failed", { paymentId: payment.id, reason: error.message })
    );
}
