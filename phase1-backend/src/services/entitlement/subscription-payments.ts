/**
 * Phase 30 (ق-272), ق-410 — the money of a plan: recorded once, and dated. One written by mistake
 * is taken back in payment-correction.ts.
 *
 * The price is the plan's: of the version the next period begins with, whose limits the payment
 * brings with it (ق-415, terms.ts), less what the first merchants' offer takes off (ق-561).
 * Whoever may manage plans records «N months were paid» and the platform says what they cost; an
 * amount of one's own — a discount, a gift, a zero — is the owner's word.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { paymentDate } from "../finance/merchant-payments.js";
import type { AccountPaymentMethod } from "../finance/payment-methods.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import {
  planFacts,
  platformActorLabelFor,
  recordPlatformAuditEvent,
} from "../platform-audit.service.js";
import { addMonths } from "./add-months.js";
import { billingSummary, setPaidThrough } from "./billing.js";
import { monthsAtOffer, offerColumns, offerSaves } from "./first-offer.js";
import { paymentBase } from "./plan-change.js";
import { subscriptionTerms } from "./terms.js";

/** Locked: two payments recorded at once must both extend, not both start from the same date. */
export async function lockSubscription(tx: Prisma.TransactionClient, merchantId: string) {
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
      plan: { select: { code: true, name: true, annualMonthsFree: true } },
      merchant: { select: { businessName: true, email: true } },
    },
  });
}

function assertBilled(subscription: { endsAt: Date | null }, monthlyPriceIqd: number) {
  if (monthlyPriceIqd <= 0)
    throw new HttpError(409, "PLAN_NOT_BILLED", "الباقة المجانية لا تُدفع. انقله إلى غيرها.");
  if (subscription.endsAt)
    throw new HttpError(
      409,
      "PLAN_NOT_BILLED",
      "التاجر في شهر التجربة — انقله إلى باقة مدفوعة أولاً ثمّ سجّل الدفعة."
    );
}

const ownersPrice = (price: number) => {
  const message = `سعر هذه المدّة ${price} د.ع. مبلغ غيره يسجّله مالك المنصّة وحده.`;
  return new HttpError(403, "OWNER_ONLY", message);
};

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

type Locked = Awaited<ReturnType<typeof lockSubscription>>;

/** The months whose money came on `paidAt`: the terms and the days they buy, and what they cost. */
async function bought(
  tx: Prisma.TransactionClient,
  subscription: Locked,
  months: number,
  paidAt: Date
) {
  const { plan, merchantId, paidThrough: before } = subscription;
  // Of the day the money came: it is the day that says when the period it pays for begins.
  const { renewal } = await subscriptionTerms(tx, subscription.id, paidAt);
  const { monthlyPriceIqd } = renewal;
  assertBilled(subscription, monthlyPriceIqd);
  const from = paymentBase(before, paidAt);
  const anchorDay = (from === before ? subscription.billingAnchorDay : null) ?? from.getUTCDate();
  const wanted = { planCode: plan.code, monthlyPriceIqd, months, from, anchorDay, paidAt };
  const offered = await monthsAtOffer(tx, merchantId, wanted);
  const price =
    priceForMonths({ ...plan, ...renewal }, months) - offerSaves(offered, monthlyPriceIqd);
  const after = addMonths(from, months, anchorDay);
  return { renewal, from, anchorDay, after, offered, price };
}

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
    const paidAt = paymentDate(input.paidAt, now);
    const months = await bought(tx, subscription, input.months, paidAt);
    const { price, after, renewal, from: periodFrom, anchorDay } = months;
    const amountIqd = input.amountIqd ?? price;
    if (amountIqd !== price && actor.kind !== "platform_owner") throw ownersPrice(price);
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
        paidThroughBefore: subscription.paidThrough,
        paidThroughAfter: after,
        anchorDayBefore: subscription.billingAnchorDay,
        planVersionId: renewal.id,
        periodFrom,
        // An amount of the owner's own is not the offer's price.
        ...offerColumns(amountIqd === price ? months.offered : 0),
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
      metadata: { ...planFacts(subscription.plan), months: input.months, amountIqd },
    });
    return { payment, billing: billingSummary({ paidThrough: after }, now) };
  });
}
