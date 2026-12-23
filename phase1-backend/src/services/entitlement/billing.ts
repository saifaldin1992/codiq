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
 * Collection is manual until a gateway exists (25أ): the owner records each payment
 * (subscription-payments.ts), and a change of plan carries the paid days over (plan-change.ts).
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { BILLING_GRACE_DAYS } from "../../../../shared/plans/renewal.js";
import type { DbClient } from "../availability/states.js";
import { termsOf } from "./terms.js";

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
export function addMonths(from: Date, months: number, anchorDay = from.getUTCDate()): Date {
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
 * ق-275: the merchant's email for the state each subscription is now in (past_due or suspended).
 * Called inside the transaction that moved the state, so the two land together. One email per
 * state per due date: the dedupe key carries the date, and the store-less unique index (ق-185)
 * turns a repeat into nothing — a later lapse, after a payment, is a new date and a new email.
 */
async function queueBillingMail(
  tx: Prisma.TransactionClient,
  subscriptionIds: string[],
  now: Date
) {
  if (subscriptionIds.length === 0) return;
  const terms = Array.from((await termsOf(tx, subscriptionIds, now)).values());
  // The price his payment is recorded at (ق-415).
  const prices = Object.fromEntries(
    terms.map((row) => [row.subscriptionId, row.renewal.monthlyPriceIqd])
  );
  await tx.$executeRaw`
    INSERT INTO notification_outbox
      (store_id, event_type, recipient_kind, channel, recipient, payload, dedupe_key, updated_at)
    SELECT NULL, 'subscription.' || s.billing_state, 'account', 'email', m.email,
           jsonb_build_object(
             'merchantId', m.id, 'businessName', m.business_name,
             'paidThrough', s.paid_through,
             'monthlyPriceIqd', ${JSON.stringify(prices)}::jsonb -> s.id::text,
             'graceEndsAt', s.paid_through + ${BILLING_GRACE_DAYS}::int * interval '1 day'),
           'subscription_' || s.billing_state || ':' || s.id || ':'
             || floor(extract(epoch FROM s.paid_through))::bigint,
           now()
    FROM merchant_subscriptions s JOIN merchants m ON m.id = s.merchant_id
    WHERE s.id = ANY(${subscriptionIds}::uuid[]) AND m.is_active
      AND s.billing_state IN ('past_due', 'suspended') AND s.paid_through IS NOT NULL
    ON CONFLICT DO NOTHING`;
}

/**
 * ق-410 — the one way a subscription's date moves: a payment, its correction, a change of plan. The
 * state is what the clock says of the new date, and a move between states leaves its event.
 */
export async function setPaidThrough(
  tx: Prisma.TransactionClient,
  subscription: { id: string; merchantId: string; billingState: string },
  move: {
    paidThrough: Date;
    anchorDay: number;
    /** Left out when the clock alone moved the state: the event then says which part of it. */
    reason?: "payment" | "payment_corrected";
    now: Date;
  }
) {
  const from = subscription.billingState;
  const to = billingStateAt(move.paidThrough, move.now);
  await tx.merchantSubscription.update({
    where: { id: subscription.id },
    data: {
      paidThrough: move.paidThrough,
      billingAnchorDay: move.anchorDay,
      billingState: to,
      ...(from === to ? {} : { billingStateAt: move.now }),
    },
  });
  if (from === to) return;
  await tx.subscriptionEvent.create({
    data: {
      subscriptionId: subscription.id,
      merchantId: subscription.merchantId,
      fromState: from,
      toState: to,
      reason: move.reason ?? (to === "suspended" ? "grace_over" : "payment_due"),
    },
  });
  if (to !== "current") await queueBillingMail(tx, [subscription.id], move.now);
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
      rows.map((row) => row.subscription_id),
      now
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
