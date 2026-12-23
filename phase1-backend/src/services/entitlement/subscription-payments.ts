/**
 * Phase 30 (ق-272), ق-410 — the money of a plan: recorded once, dated, and corrected when it was
 * written by mistake.
 *
 * The price is the plan's: of the version the next period begins with, whose limits the payment
 * brings with it (ق-415, terms.ts). Whoever may manage plans records «N months were paid» and the
 * platform says what they cost; an amount of one's own — a discount, a gift, a zero — is the
 * owner's word.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { paymentDate } from "../finance/merchant-payments.js";
import type { AccountPaymentMethod } from "../finance/payment-methods.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import { platformActorLabelFor, recordPlatformAuditEvent } from "../platform-audit.service.js";
import { addMonths, billingSummary, setPaidThrough } from "./billing.js";
import { paymentBase } from "./plan-change.js";
import { subscriptionTerms } from "./terms.js";

/** Locked: two payments recorded at once must both extend, not both start from the same date. */
async function lockSubscription(tx: Prisma.TransactionClient, merchantId: string) {
  const locked = UUID_PATTERN.test(merchantId)
    ? await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM merchant_subscriptions
         WHERE merchant_id = ${merchantId}::uuid AND status = 'active' FOR UPDATE`
    : [];
  if (locked.length === 0)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا اشتراك فعّالاً لهذا التاجر.");
  return tx.merchantSubscription.findUniqueOrThrow({
    where: { id: locked[0].id },
    select: {
      id: true,
      merchantId: true,
      endsAt: true,
      paidThrough: true,
      billingState: true,
      billingAnchorDay: true,
      plan: { select: { code: true, annualMonthsFree: true } },
      merchant: { select: { businessName: true, email: true } },
    },
  });
}

function assertBilled(subscription: { endsAt: Date | null }, monthlyPriceIqd: number) {
  if (monthlyPriceIqd <= 0)
    throw new HttpError(409, "PLAN_NOT_BILLED", "الخطة المجانية لا تُدفع — انقله إلى خطة مدفوعة.");
  if (subscription.endsAt)
    throw new HttpError(
      409,
      "PLAN_NOT_BILLED",
      "التاجر في شهر التجربة — انقله إلى خطة مدفوعة أولاً ثمّ سجّل الدفعة."
    );
}

/**
 * ق-288: what `months` cost. Each whole year paid at once leaves out the plan's free months
 * («شهران مجّاناً» by default): 12 months of a 40,000 plan are 400,000, not 480,000.
 */
export function priceForMonths(
  plan: { monthlyPriceIqd: number; annualMonthsFree: number },
  months: number
): number {
  const freeMonths = Math.floor(months / 12) * plan.annualMonthsFree;
  return plan.monthlyPriceIqd * (months - freeMonths);
}

const PAYMENT = {
  id: true,
  amountIqd: true,
  months: true,
  method: true,
  paidAt: true,
  paidThroughAfter: true,
  createdAt: true,
} satisfies Prisma.SubscriptionPaymentSelect;

/** It extends from the day the plan was due (`paymentBase`); the due day of the month is kept. */
export async function recordSubscriptionPayment(
  merchantId: string,
  input: {
    requestId: string;
    months: number;
    amountIqd?: number;
    method?: AccountPaymentMethod;
    paidAt?: string;
    note?: string;
  },
  actor: PlatformActor
) {
  return prisma.$transaction(async (tx) => {
    const subscription = await lockSubscription(tx, merchantId);
    const now = new Date();
    const repeated = await tx.subscriptionPayment.findUnique({
      where: { merchantId_requestId: { merchantId, requestId: input.requestId } },
      select: PAYMENT,
    });
    if (repeated) return { payment: repeated, billing: billingSummary(subscription, now) };
    const { renewal } = await subscriptionTerms(tx, subscription.id, now);
    assertBilled(subscription, renewal.monthlyPriceIqd);
    const price = priceForMonths({ ...subscription.plan, ...renewal }, input.months);
    const amountIqd = input.amountIqd ?? price;
    if (amountIqd !== price && actor.kind !== "platform_owner")
      throw new HttpError(
        403,
        "OWNER_ONLY",
        `سعر هذه المدّة ${price} د.ع. مبلغ غيره يسجّله مالك المنصّة وحده.`
      );
    const paidAt = paymentDate(input.paidAt, now);
    const before = subscription.paidThrough;
    const base = paymentBase(before, paidAt);
    const anchorDay = (base === before ? subscription.billingAnchorDay : null) ?? base.getUTCDate();
    const after = addMonths(base, input.months, anchorDay);
    await setPaidThrough(tx, subscription, {
      paidThrough: after,
      anchorDay,
      reason: "payment",
      now,
    });
    const payment = await tx.subscriptionPayment.create({
      data: {
        subscriptionId: subscription.id,
        merchantId,
        amountIqd,
        months: input.months,
        paidThroughBefore: before,
        paidThroughAfter: after,
        anchorDayBefore: subscription.billingAnchorDay,
        planVersionId: renewal.id,
        periodFrom: base,
        method: input.method ?? "other",
        paidAt,
        requestId: input.requestId,
        recordedByLabel: await platformActorLabelFor(tx, actor),
        note: input.note?.trim() || null,
      },
      select: PAYMENT,
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "subscription",
      entityId: merchantId,
      entityLabel: subscription.merchant.businessName || subscription.merchant.email,
      action: "subscription_payment_recorded",
      actor,
      metadata: { planCode: subscription.plan.code, months: input.months, amountIqd },
    });
    return { payment, billing: billingSummary({ paidThrough: after }, now) };
  });
}

/**
 * The last payment of the running subscription was written by mistake: it stays in the record with
 * its correction beside it, and the subscription goes back to the date it had before.
 */
export async function correctSubscriptionPayment(
  actor: PlatformActor,
  merchantId: string,
  paymentId: string,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    const subscription = await lockSubscription(tx, merchantId);
    const payment = UUID_PATTERN.test(paymentId)
      ? await tx.subscriptionPayment.findFirst({
          where: { id: paymentId, merchantId },
          include: { correction: { select: { id: true } } },
        })
      : null;
    if (!payment) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الدفعة غير موجودة.");
    if (payment.correction)
      throw new HttpError(409, "PAYMENT_ALREADY_CORRECTED", "هذه الدفعة مُصحَّحة من قبل.");
    // The dates are a chain: only its last link can be taken off.
    const last =
      payment.subscriptionId === subscription.id &&
      payment.paidThroughAfter.valueOf() === subscription.paidThrough?.valueOf();
    if (!last)
      throw new HttpError(
        409,
        "PAYMENT_NOT_LAST",
        "تُصحَّح آخر دفعة على الاشتراك الحالي. صحّح ما بعدها أولاً."
      );
    const now = new Date();
    const paidThrough = payment.paidThroughBefore ?? payment.createdAt;
    const anchorDay = payment.anchorDayBefore ?? paidThrough.getUTCDate();
    await tx.subscriptionPaymentCorrection.create({
      data: {
        paymentId: payment.id,
        reason,
        recordedByLabel: await platformActorLabelFor(tx, actor),
      },
    });
    await setPaidThrough(tx, subscription, {
      paidThrough,
      anchorDay,
      reason: "payment_corrected",
      now,
    });
    await recordPlatformAuditEvent(tx, {
      entityType: "subscription",
      entityId: merchantId,
      entityLabel: subscription.merchant.businessName || subscription.merchant.email,
      action: "subscription_payment_corrected",
      actor,
      metadata: { paymentId: payment.id, amountIqd: payment.amountIqd, reason },
    });
    return { billing: billingSummary({ paidThrough }, now) };
  });
}
