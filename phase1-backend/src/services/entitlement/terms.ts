/**
 * ق-415 — which published terms a subscription is on, and which its next payment buys.
 *
 * A period keeps the version it was paid under: its price, its commission and its limits change
 * together, on the day a new period begins. The day is the clock's (ق-239): a payment made early
 * names the version of the period it bought, and no job has to run for the day to come. A period
 * with no payment that names its terms runs on the version the subscription was made with.
 *
 * The next payment buys the newest version published RENEWAL_NOTICE_DAYS or more before the period
 * it pays for begins, so the merchant hears the price before he is asked for it; a later one waits
 * for the due day after. That period begins on the day he was due, and once the week of grace has
 * passed, on the day he pays (`paymentBase`). His screen, the mail, the wallet, the owner's list,
 * the payment and the limits all read the answer here.
 */
import { Prisma } from "@prisma/client";
import { BILLING_GRACE_DAYS, RENEWAL_NOTICE_DAYS } from "../../../../shared/plans/renewal.js";
import type { DbClient } from "./plans.js";

export interface PlanTerms {
  id: string;
  version: number;
  monthlyPriceIqd: number;
  commissionBps: number;
  limits: Record<string, number>;
}

export interface SubscriptionTerms {
  subscriptionId: string;
  merchantId: string;
  planCode: string;
  paidThrough: Date | null;
  /** The period running now. */
  current: PlanTerms;
  /** The last period paid for: the current one, unless he paid early. */
  last: PlanTerms;
  /** What the next payment buys, and the day that begins; null: the day he pays. */
  renewal: PlanTerms;
  renewalFrom: Date | null;
  /** The first period paid early on other terms, and the day it begins. */
  ahead: PlanTerms | null;
  aheadFrom: Date | null;
}

/** The periods of `subscription` that name their terms, without the payments taken back. */
const paidPeriods = (subscription: Prisma.Sql) => Prisma.sql`
  subscription_payments p
  WHERE p.subscription_id = ${subscription} AND p.period_from IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM subscription_payment_corrections c WHERE c.payment_id = p.id)`;

const LAST_FIRST = Prisma.sql`ORDER BY p.period_from DESC, p.created_at DESC LIMIT 1`;

/** The day the next payment's period begins; null where that is the day of the payment itself. */
const renewalFrom = (now: Date) => Prisma.sql`
  CASE WHEN ${now}::timestamptz
              <= s.paid_through + make_interval(days => ${BILLING_GRACE_DAYS}::int)
       THEN s.paid_through END`;

/** The id of the version in force at `now`, for the subscription aliased `s`. */
export const versionInForce = (now: Date) => Prisma.sql`
  COALESCE((SELECT p.plan_version_id FROM ${paidPeriods(Prisma.sql`s.id`)}
              AND p.period_from <= ${now} ${LAST_FIRST}), s.plan_version_id)`;

const termsJson = (id: Prisma.Sql) => Prisma.sql`
  (SELECT jsonb_build_object('id', v.id, 'version', v.version, 'limits', v.limits,
            'monthlyPriceIqd', v.monthly_price_iqd, 'commissionBps', v.commission_bps)
     FROM plan_versions v WHERE v.id = ${id})`;

export async function termsOf(client: DbClient, subscriptionIds: string[], now = new Date()) {
  if (subscriptionIds.length === 0) return new Map<string, SubscriptionTerms>();
  const rows = await client.$queryRaw<SubscriptionTerms[]>`
    WITH held AS (
      SELECT s.id, s.merchant_id, s.plan_id, s.paid_through, ${renewalFrom(now)} AS renewal_from,
             ${versionInForce(now)} AS current_id,
             COALESCE((SELECT p.plan_version_id FROM ${paidPeriods(Prisma.sql`s.id`)}
                       ${LAST_FIRST}), s.plan_version_id) AS last_id
        FROM merchant_subscriptions s WHERE s.id = ANY(${subscriptionIds}::uuid[])
    ), renewing AS (
      SELECT h.*, COALESCE((
               SELECT v.id FROM plan_versions v JOIN plan_versions l ON l.id = h.last_id
                WHERE v.plan_id = h.plan_id AND v.version > l.version
                  AND v.created_at <= COALESCE(h.renewal_from, ${now}::timestamptz) - CASE
                        WHEN h.paid_through IS NULL THEN interval '0'
                        ELSE make_interval(days => ${RENEWAL_NOTICE_DAYS}::int) END
                ORDER BY v.version DESC LIMIT 1), h.last_id) AS renewal_id
        FROM held h
    )
    SELECT r.id AS "subscriptionId", r.merchant_id AS "merchantId", r.paid_through AS "paidThrough",
           (SELECT code FROM plans WHERE id = r.plan_id) AS "planCode",
           ${termsJson(Prisma.sql`r.current_id`)} AS "current",
           ${termsJson(Prisma.sql`r.last_id`)} AS "last",
           ${termsJson(Prisma.sql`r.renewal_id`)} AS "renewal", r.renewal_from AS "renewalFrom",
           ${termsJson(Prisma.sql`next.plan_version_id`)} AS "ahead",
           next.period_from AS "aheadFrom"
      FROM renewing r
      LEFT JOIN LATERAL (
        SELECT p.plan_version_id, p.period_from FROM ${paidPeriods(Prisma.sql`r.id`)}
           AND p.period_from > ${now} AND p.plan_version_id <> r.current_id
         ORDER BY p.period_from LIMIT 1) next ON true`;
  return new Map(rows.map((row) => [row.subscriptionId, row]));
}

export async function subscriptionTerms(client: DbClient, subscriptionId: string, now?: Date) {
  const terms = (await termsOf(client, [subscriptionId], now)).get(subscriptionId);
  if (!terms) throw new Error(`subscription ${subscriptionId} is not there`);
  return terms;
}

/** When his terms will differ from today's: already paid for, or with the next payment. */
export function comingTerms(terms: SubscriptionTerms) {
  if (terms.ahead && terms.aheadFrom)
    return { from: terms.aheadFrom, paid: true, terms: terms.ahead };
  if (terms.paidThrough && terms.renewal.id !== terms.current.id)
    return { from: terms.renewalFrom, paid: false, terms: terms.renewal };
  return null;
}
