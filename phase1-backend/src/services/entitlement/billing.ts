/**
 * Phase 30 — paying for a plan (ق-269, ق-272, ق-273).
 *
 * A billed subscription carries `paid_through`. The rule is the clock's:
 *   now ≤ paid_through               → current
 *   ≤ paid_through + 7 days (grace)  → past_due   — the store still sells, the merchant is warned
 *   later                            → suspended  — shoppers meet maintenance, the dashboard works
 *
 * The HOLD is read from the clock at request time (`billingHoldForStore`), like a maintenance
 * window (ق-250): a worker that stalls must not keep an unpaid store selling, and a payment must
 * lift it on the next request, not on the next pass. `billing_state` is the RECORD of the same rule
 * — written forward by `advanceBillingStates`, back to current only by a payment — so the owner's
 * list and the event history have something to read. `store.status` is never touched: the merchant
 * cannot switch the hold off, and when it lifts the store is exactly as he left it.
 *
 * Collection is manual until a gateway exists (25أ): the owner records each payment.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { recordPlatformAuditEvent, platformActorLabelFor } from "../platform-audit.service.js";
import type { DbClient } from "../availability/states.js";

export const BILLING_GRACE_DAYS = 7;
const DAY_MS = 86_400_000;
const GRACE_MS = BILLING_GRACE_DAYS * DAY_MS;

/** How often the worker records state changes. The hold itself does not wait for it. */
export const BILLING_SCAN_INTERVAL_MS = 10 * 60_000;

type BillingState = "current" | "past_due" | "suspended";

export function billingStateAt(paidThrough: Date | null, now: Date = new Date()): BillingState {
  if (!paidThrough || now.valueOf() <= paidThrough.valueOf()) return "current";
  if (now.valueOf() <= paidThrough.valueOf() + GRACE_MS) return "past_due";
  return "suspended";
}

/**
 * Calendar months, clamped: 31 January + 1 month is 28/29 February, not 3 March. `anchorDay` is the
 * day the subscription is due on (ق-347): 28 February + 1 month is 31 March for a subscription due
 * on the 31st, not 28 March — the clamp is one month's, not every month's after it.
 */
function addMonths(from: Date, months: number, anchorDay = from.getUTCDate()): Date {
  const result = new Date(from);
  const day = anchorDay;
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/** What the merchant and the owner are shown. `state` is the clock's, never a stale column. */
export function billingSummary(row: { paidThrough: Date | null } | null, now = new Date()) {
  const paidThrough = row?.paidThrough ?? null;
  return {
    state: billingStateAt(paidThrough, now),
    paidThrough,
    graceEndsAt: paidThrough ? new Date(paidThrough.valueOf() + GRACE_MS) : null,
  };
}

/** True when the store's merchant is past grace: shoppers see maintenance (ق-269). */
export async function billingHoldForStore(
  storeId: string,
  now: Date = new Date(),
  client: DbClient = prisma
): Promise<boolean> {
  const held = await client.merchantSubscription.findFirst({
    where: {
      status: "active",
      paidThrough: { lt: new Date(now.valueOf() - GRACE_MS) },
      merchant: { stores: { some: { id: storeId } } },
    },
    select: { id: true },
  });
  return held !== null;
}

/**
 * Called by the single subscription write path for the row it just created (ق-272). The free plan
 * is not billed. A paid plan is either paid for a month on the spot, or due now with the grace
 * week running.
 */
export async function startBilling(
  tx: Prisma.TransactionClient,
  subscription: { id: string; merchantId: string },
  monthlyPriceIqd: number,
  input: { paymentReceived: boolean; recordedByLabel: string }
) {
  if (monthlyPriceIqd <= 0) return;
  const now = new Date();
  if (input.paymentReceived) {
    const paidThrough = addMonths(now, 1);
    await tx.merchantSubscription.update({
      where: { id: subscription.id },
      data: { paidThrough, billingState: "current", billingAnchorDay: now.getUTCDate() },
    });
    await tx.subscriptionPayment.create({
      data: {
        subscriptionId: subscription.id,
        merchantId: subscription.merchantId,
        amountIqd: monthlyPriceIqd,
        months: 1,
        paidThroughBefore: null,
        paidThroughAfter: paidThrough,
        recordedByLabel: input.recordedByLabel,
      },
    });
    return;
  }
  await tx.merchantSubscription.update({
    where: { id: subscription.id },
    data: {
      paidThrough: now,
      billingState: "past_due",
      billingStateAt: now,
      billingAnchorDay: now.getUTCDate(),
    },
  });
  await tx.subscriptionEvent.create({
    data: {
      subscriptionId: subscription.id,
      merchantId: subscription.merchantId,
      fromState: "current",
      toState: "past_due",
      reason: "payment_due",
    },
  });
  await queueBillingMail(tx, [subscription.id]);
}

/**
 * ق-275: the merchant's email for the state each subscription is now in (past_due or suspended).
 * Called inside the transaction that moved the state, so the two land together. One email per
 * state per due date: the dedupe key carries the date, and the store-less unique index (ق-185)
 * turns a repeat into nothing — a later lapse, after a payment, is a new date and a new email.
 */
async function queueBillingMail(tx: Prisma.TransactionClient, subscriptionIds: string[]) {
  if (subscriptionIds.length === 0) return;
  await tx.$executeRaw`
    INSERT INTO notification_outbox
      (store_id, event_type, recipient_kind, channel, recipient, payload, dedupe_key, updated_at)
    SELECT NULL, 'subscription.' || s.billing_state, 'account', 'email', m.email,
           jsonb_build_object(
             'merchantId', m.id, 'businessName', m.business_name,
             'paidThrough', s.paid_through,
             'graceEndsAt', s.paid_through + ${BILLING_GRACE_DAYS}::int * interval '1 day'),
           'subscription_' || s.billing_state || ':' || s.id || ':'
             || floor(extract(epoch FROM s.paid_through))::bigint,
           now()
    FROM merchant_subscriptions s JOIN merchants m ON m.id = s.merchant_id
    WHERE s.id = ANY(${subscriptionIds}::uuid[]) AND m.is_active
      AND s.billing_state IN ('past_due', 'suspended') AND s.paid_through IS NOT NULL
    ON CONFLICT DO NOTHING`;
}

/** Locked: two payments recorded at once must both extend, not both start from the same date. */
async function lockBilledSubscription(tx: Prisma.TransactionClient, merchantId: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM merchant_subscriptions
    WHERE merchant_id = ${merchantId}::uuid AND status = 'active'
    ORDER BY started_at DESC LIMIT 1 FOR UPDATE`;
  if (locked.length === 0)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "لا اشتراك فعّالاً لهذا التاجر.");
  const subscription = await tx.merchantSubscription.findUniqueOrThrow({
    where: { id: locked[0].id },
    select: {
      id: true,
      endsAt: true,
      paidThrough: true,
      billingState: true,
      billingAnchorDay: true,
      plan: { select: { code: true, monthlyPriceIqd: true, annualMonthsFree: true } },
      merchant: { select: { businessName: true, email: true } },
    },
  });
  if (subscription.plan.monthlyPriceIqd <= 0)
    throw new HttpError(409, "PLAN_NOT_BILLED", "الخطة المجانية لا تُدفع — انقله إلى خطة مدفوعة.");
  if (subscription.endsAt)
    throw new HttpError(
      409,
      "PLAN_NOT_BILLED",
      "التاجر في شهر التجربة — انقله إلى خطة مدفوعة أولاً ثمّ سجّل الدفعة."
    );
  return subscription;
}

/** Back to current, and the move recorded when he was late. */
async function markPaid(
  tx: Prisma.TransactionClient,
  subscription: { id: string; billingState: string },
  merchantId: string,
  paidThrough: Date,
  now: Date,
  anchorDay: number
) {
  const wasLate = subscription.billingState !== "current";
  await tx.merchantSubscription.update({
    where: { id: subscription.id },
    data: {
      paidThrough,
      billingState: "current",
      billingAnchorDay: anchorDay,
      ...(wasLate ? { billingStateAt: now } : {}),
    },
  });
  if (wasLate)
    await tx.subscriptionEvent.create({
      data: {
        subscriptionId: subscription.id,
        merchantId,
        fromState: subscription.billingState,
        toState: "current",
        reason: "payment",
      },
    });
}

/**
 * ق-288: what `months` cost when the owner does not type the amount. Each whole year paid at once
 * leaves out the plan's free months («شهران مجّاناً» by default): 12 months of a 40,000 plan are
 * 400,000, not 480,000.
 */
export function priceForMonths(
  plan: { monthlyPriceIqd: number; annualMonthsFree: number },
  months: number
): number {
  const freeMonths = Math.floor(months / 12) * plan.annualMonthsFree;
  return plan.monthlyPriceIqd * (months - freeMonths);
}

/**
 * The owner records money received. It extends from the due date when paid early, and from today
 * when paid late — a merchant suspended for a month does not owe the month he could not sell in.
 */
export async function recordSubscriptionPayment(
  merchantId: string,
  input: { months: number; amountIqd?: number; note?: string },
  actor: PlatformActor
) {
  return prisma.$transaction(async (tx) => {
    const subscription = await lockBilledSubscription(tx, merchantId);
    const now = new Date();
    const before = subscription.paidThrough;
    // Early: from the due date, on its day of the month. Late: from today, which becomes the day.
    const early = before !== null && before > now;
    const anchorDay = early
      ? (subscription.billingAnchorDay ?? before.getUTCDate())
      : now.getUTCDate();
    const after = addMonths(early ? before : now, input.months, anchorDay);
    const amountIqd = input.amountIqd ?? priceForMonths(subscription.plan, input.months);
    await markPaid(tx, subscription, merchantId, after, now, anchorDay);
    const payment = await tx.subscriptionPayment.create({
      data: {
        subscriptionId: subscription.id,
        merchantId,
        amountIqd,
        months: input.months,
        paidThroughBefore: before,
        paidThroughAfter: after,
        recordedByLabel: await platformActorLabelFor(tx, actor),
        note: input.note?.trim() || null,
      },
      select: { id: true, amountIqd: true, months: true, paidThroughAfter: true, createdAt: true },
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
 * The worker's pass: moves billed subscriptions FORWARD (current → past_due → suspended) and
 * writes one event and one email (ق-275) per move, in one transaction. Rows another pass holds
 * are skipped, and a row it already moved is not moved again, so overlapping passes write each
 * event once.
 */
export async function advanceBillingStates(now: Date = new Date()) {
  const graceCutoff = new Date(now.valueOf() - GRACE_MS);
  const moved = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ subscription_id: string; to_state: BillingState }>>`
    WITH due AS (
      SELECT id, merchant_id, billing_state AS from_state,
             CASE WHEN paid_through < ${graceCutoff}
                  THEN 'suspended' ELSE 'past_due' END AS to_state
      FROM merchant_subscriptions
      WHERE status = 'active' AND paid_through IS NOT NULL AND paid_through < ${now}
        AND billing_state <> 'suspended'
      FOR UPDATE SKIP LOCKED
    ), moved AS (
      UPDATE merchant_subscriptions s
      SET billing_state = due.to_state, billing_state_at = ${now}, updated_at = ${now}
      FROM due
      WHERE s.id = due.id AND s.billing_state = due.from_state
        AND (due.from_state = 'current' OR due.to_state = 'suspended')
        AND due.from_state <> due.to_state
      RETURNING s.id, s.merchant_id, due.from_state, due.to_state
    )
    INSERT INTO subscription_events (subscription_id, merchant_id, from_state, to_state, reason)
    SELECT id, merchant_id, from_state, to_state,
           CASE WHEN to_state = 'suspended' THEN 'grace_over' ELSE 'payment_due' END
    FROM moved
    RETURNING subscription_id, to_state`;
    await queueBillingMail(
      tx,
      rows.map((row) => row.subscription_id)
    );
    return rows;
  });
  return {
    pastDue: moved.filter((row) => row.to_state === "past_due").length,
    suspended: moved.filter((row) => row.to_state === "suspended").length,
  };
}

/** The active subscription's billing, for the merchant's own screens. */
export async function merchantBilling(merchantId: string, client: DbClient = prisma) {
  const row = await client.merchantSubscription.findFirst({
    where: { merchantId, status: "active" },
    orderBy: { startedAt: "desc" },
    select: { paidThrough: true },
  });
  return billingSummary(row);
}
