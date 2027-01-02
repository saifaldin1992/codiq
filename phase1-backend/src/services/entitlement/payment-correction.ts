/**
 * ق-410 — a payment written by mistake is taken back: it stays in the record with its correction
 * beside it, and the subscription is due when it would have been without it.
 *
 * The dates are a chain. Each payment begins where the one before it ended, and a change of plan
 * carries the paid days over at their value, so whatever came after the mistake is worked out again
 * from the day before it. A payment is never edited: one whose dates move is corrected too, and
 * written again with the dates it has now. The free plan carries no days, and the chain ends there.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import { platformActorLabelFor, recordPlatformAuditEvent } from "../platform-audit.service.js";
import { addMonths } from "./add-months.js";
import { billingSummary, setPaidThrough } from "./billing.js";
import { paymentBase, planChangeOutcome, subscriptionAt } from "./plan-change.js";
import { lockSubscription } from "./subscription-payments.js";

type Tx = Prisma.TransactionClient;
/** A day a subscription is due, and the day of the month it keeps. */
interface Due {
  paidThrough: Date;
  anchorDay: number;
}

const DATED_AGAIN = "أُعيد حساب تاريخها بعد تصحيح دفعة قبلها.";

/** A later payment, from the day the subscription is due without the mistake. */
async function payAgain(
  tx: Tx,
  payment: Prisma.SubscriptionPaymentGetPayload<object>,
  due: Due,
  recordedByLabel: string
): Promise<Due> {
  const base = paymentBase(due.paidThrough, payment.paidAt);
  const anchorDay = base === due.paidThrough ? due.anchorDay : base.getUTCDate();
  const after = { paidThrough: addMonths(base, payment.months, anchorDay), anchorDay };
  if (payment.paidThroughBefore?.valueOf() === due.paidThrough.valueOf())
    return { ...after, paidThrough: payment.paidThroughAfter };
  await tx.subscriptionPaymentCorrection.create({
    data: { paymentId: payment.id, reason: DATED_AGAIN, recordedByLabel },
  });
  const { id: _id, createdAt: _createdAt, requestId: _requestId, ...said } = payment;
  await tx.subscriptionPayment.create({
    data: {
      ...said,
      paidThroughBefore: due.paidThrough,
      anchorDayBefore: due.anchorDay,
      paidThroughAfter: after.paidThrough,
      periodFrom: payment.planVersionId ? base : null,
    },
  });
  return after;
}

/** Follows `due` from one subscription to the running one; null where a free plan ended it. */
async function followToCurrent(
  tx: Tx,
  from: { id: string; merchantId: string; startedAt: Date },
  due: Due,
  recordedByLabel: string
): Promise<Due | null> {
  const chain = await tx.merchantSubscription.findMany({
    where: { merchantId: from.merchantId, startedAt: { gte: from.startedAt } },
    orderBy: { startedAt: "asc" },
    select: {
      id: true,
      endsAt: true,
      planVersion: { select: { monthlyPriceIqd: true } },
      payments: { where: { correction: null }, orderBy: { paidThroughAfter: "asc" } },
    },
  });
  const [first, ...later] = chain;
  let [before, now] = [first, due];
  for (const next of later) {
    const { paidThrough, anchorDay: billingAnchorDay } = now;
    await tx.merchantSubscription.update({
      where: { id: before.id },
      data: { paidThrough, billingAnchorDay },
    });
    const movedAt = before.endsAt!;
    const held = await subscriptionAt(tx, { id: before.id }, movedAt);
    const { billing } = planChangeOutcome(held, next.planVersion, null, movedAt);
    if (!billing) return null;
    now = { paidThrough: billing.due, anchorDay: billing.dueDay };
    for (const payment of next.payments) now = await payAgain(tx, payment, now, recordedByLabel);
    before = next;
  }
  return now;
}

/** The last payment of its subscription, whether that one runs still or his days moved from it. */
export async function correctSubscriptionPayment(
  actor: PlatformActor,
  merchantId: string,
  paymentId: string,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockSubscription(tx, merchantId);
    const payment = UUID_PATTERN.test(paymentId)
      ? await tx.subscriptionPayment.findFirst({
          where: { id: paymentId, merchantId },
          include: {
            correction: { select: { id: true } },
            subscription: {
              select: { id: true, merchantId: true, startedAt: true, paidThrough: true },
            },
          },
        })
      : null;
    if (!payment) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الدفعة غير موجودة.");
    if (payment.correction)
      throw new HttpError(409, "PAYMENT_ALREADY_CORRECTED", "هذه الدفعة مُصحَّحة من قبل.");
    if (payment.paidThroughAfter.valueOf() !== payment.subscription.paidThrough?.valueOf())
      throw new HttpError(
        409,
        "PAYMENT_NOT_LAST",
        "تُصحَّح آخر دفعة على الاشتراك. صحّح ما بعدها أولاً."
      );
    const recordedByLabel = await platformActorLabelFor(tx, actor);
    await tx.subscriptionPaymentCorrection.create({
      data: { paymentId: payment.id, reason, recordedByLabel },
    });
    const paidThrough = payment.paidThroughBefore ?? payment.createdAt;
    const anchorDay = payment.anchorDayBefore ?? paidThrough.getUTCDate();
    const without = { paidThrough, anchorDay };
    const due = await followToCurrent(tx, payment.subscription, without, recordedByLabel);
    const now = new Date();
    if (due) await setPaidThrough(tx, current, { ...due, reason: "payment_corrected", now });
    await recordPlatformAuditEvent(tx, {
      entityType: "subscription",
      entityId: merchantId,
      entityLabel: current.merchant.businessName || current.merchant.email,
      action: "subscription_payment_corrected",
      actor,
      metadata: { paymentId: payment.id, amountIqd: payment.amountIqd, reason },
    });
    return { billing: billingSummary(due ?? current, now) };
  });
}
