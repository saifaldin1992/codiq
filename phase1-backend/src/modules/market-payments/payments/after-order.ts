/**
 * Market payments — after the order changes: money follows the order. payments.service.ts
 * re-exports what its importers use (review batch 2, ت-٨).
 *
 * `onOrderStatusChanged` hears it the moment it happens; `paymentsCatchUp`, on the worker's tick,
 * finds what no one heard — the process stopped between the order's change and this, or between an
 * approved plan and its order (ق-411). Both end in the same claims, so whichever comes first acts
 * and the other finds nothing to do.
 */
import type { MarketPayment, StoreOrder } from "@prisma/client";
import { prisma } from "../../../db/prisma.js";
import { dbForMarket } from "../../../db/tenant-router.js";
import { logger } from "../../../logging/logger.js";
import { event } from "./events.js";
import { cancelUnpaidOrder } from "./cancel-unpaid.js";
import { refundCard } from "./card.js";
import { attachInstalmentPlan } from "./instalments.js";
import { letPlanGo } from "./lender-sync.js";

const ENDED = ["cancelled", "rejected", "returned"];
type Payment = { id: string; method: string; status: string; amountIqd: number };

/** Subscribed to order.status_changed. */
export async function onOrderStatusChanged(payload: { orderId: string; to: string }) {
  if (!ENDED.includes(payload.to)) return;
  const payment = await prisma.marketPayment.findUnique({ where: { orderId: payload.orderId } });
  if (payment) await followOrder(payment, payload);
}

async function followOrder(payment: Payment, order: { orderId: string; to: string }) {
  if (payment.method === "partner") return refundByPartner(payment, order);
  if (payment.method === "instalments") {
    // G8: goods that came back leave a plan that covers nothing; an order that never went out
    // leaves no plan.
    await letPlanGo(payment.id, "approved", order.to === "returned" ? "adjusting" : "cancelled");
    return;
  }
  if (payment.status === "paid")
    await refundCard(payment.id, order.to === "returned" ? "أُرجع الطلب." : "أُلغي الطلب.");
  else if (payment.status === "pending" || payment.status === "failed")
    await prisma.marketPayment.update({
      where: { id: payment.id },
      data: { status: "cancelled" },
    });
}

/**
 * M13b: the partner holds the money; it is told to give it back (its refund API lands with the
 * contract).
 */
async function refundByPartner(payment: Payment, order: { orderId: string; to: string }) {
  const claimed = await prisma.marketPayment.updateMany({
    where: { id: payment.id, status: "paid" },
    data: { status: "refunded", refundedIqd: payment.amountIqd },
  });
  if (claimed.count !== 1) return;
  await event(payment.id, "refund_requested", {
    amountIqd: payment.amountIqd,
    detail: { reason: order.to },
  });
  await prisma.storeOrder.update({
    where: { id: order.orderId },
    data: { paymentStatus: "refunded" },
  });
}

/** No checkout takes longer; the database's clock dates the order and ours the plan. */
const CHECKOUT_MS = 10 * 60 * 1000;
const CLOCKS_MS = 60 * 1000;
const BATCH = 100;

/** The worker's pass: payments whose order ended unheard, and approved plans without an order. */
export async function paymentsCatchUp(now = new Date()) {
  const unheard = await prisma.marketPayment.findMany({
    where: {
      OR: [
        { method: "instalments", status: "approved" },
        { method: "partner", status: "paid" },
      ],
      order: { status: { in: ENDED } },
    },
    include: { order: { select: { id: true, status: true } } },
    orderBy: { updatedAt: "asc" },
    take: BATCH,
  });
  for (const payment of unheard)
    await followOrder(payment, { orderId: payment.order!.id, to: payment.order!.status });
  return { unheard: unheard.length, alone: await tieAlonePlans(now) };
}

/**
 * A checkout cut off after the lender approved: the plan goes to the order it covers. One with no
 * such order is let go, and with it an order whose amount moved away from the plan's.
 */
async function tieAlonePlans(now: Date) {
  const alone = await prisma.marketPayment.findMany({
    where: {
      method: "instalments",
      status: "approved",
      orderId: null,
      paidAt: { lt: new Date(now.valueOf() - 2 * CHECKOUT_MS) },
    },
    orderBy: { paidAt: "asc" },
    take: BATCH,
  });
  const uncovered: MarketPayment[] = [];
  for (const plan of alone) {
    const covered = (await unpaidOrdersOf(plan)).find((order) => goodsOf(order) === plan.amountIqd);
    if (covered) await attachInstalmentPlan(plan.id, covered.id);
    else uncovered.push(plan);
  }
  for (const plan of uncovered) {
    for (const order of await unpaidOrdersOf(plan))
      await cancelUnpaidOrder(order, plan.id, "تغيّر مبلغ التقسيط.");
    await letPlanGo(plan.id, "approved", "cancelled", "plan_abandoned");
  }
  if (alone.length)
    logger.warn("payments.plans_without_order", {
      tied: alone.length - uncovered.length,
      letGo: uncovered.length,
    });
  return alone.length;
}

const goodsOf = (order: StoreOrder) =>
  order.subtotalIqd - order.discountIqd - order.loyaltyDiscountIqd - order.platformDiscountIqd;

/** The shopper's instalment orders at this store, placed in the plan's checkout, with no plan. */
function unpaidOrdersOf(plan: MarketPayment) {
  const approved = plan.paidAt!.valueOf();
  return dbForMarket().storeOrder.findMany({
    where: {
      storeId: plan.storeId,
      customer: { shopperId: plan.shopperId },
      paymentMethodCode: "market_instalments",
      createdAt: { gte: new Date(approved - CLOCKS_MS), lte: new Date(approved + CHECKOUT_MS) },
      marketPayment: null,
      status: { notIn: ENDED },
    },
    orderBy: { createdAt: "asc" },
  });
}
