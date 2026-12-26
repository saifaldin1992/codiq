/**
 * ق-415 — the merchant hears the terms his next period begins with before it is due.
 *
 * One mail per new version and due day, queued by the billing pass from NOTICE_WINDOW_DAYS before
 * the day; his subscription screen says the same thing from the same numbers (`termsChanges`). A
 * version is published RENEWAL_NOTICE_DAYS before the day or it waits for the next one (terms.ts),
 * so the mail always has that long.
 */
import { prisma } from "../../db/prisma.js";
import {
  FEATURE_LABELS,
  MONTHLY_CODES,
  PLAN_FEATURE_CODES,
  PLAN_SWITCH_CODES,
  SWITCH_LABELS,
  switchesFrom,
} from "./plans.js";
import { RENEWAL_NOTICE_DAYS } from "../../../../shared/plans/renewal.js";
import { termsOf, type PlanTerms } from "./terms.js";

/** A monthly subscriber is told once the version is published; a yearly one, a month before. */
const NOTICE_WINDOW_DAYS = 31;
const BATCH = 500;

export interface TermsChange {
  label: string;
  /** A count, the market commission in basis points, or a feature that is open (1) or shut (0). */
  unit: "count" | "bps" | "switch";
  from: number;
  to: number;
}

const codesRow = (from: number, to: number): TermsChange => ({
  label: "رموز الشهر",
  unit: "count",
  from,
  to,
});

/** What differs between two versions beside the price, in the words of the plans screen. */
export function termsChanges(before: PlanTerms, after: PlanTerms): TermsChange[] {
  const [wasOpen, isOpen] = [switchesFrom(before.limits), switchesFrom(after.limits)];
  const rows: TermsChange[] = [
    ...PLAN_FEATURE_CODES.map((code) => ({
      label: FEATURE_LABELS[code],
      unit: "count" as const,
      from: before.limits[code] ?? 0,
      to: after.limits[code] ?? 0,
    })),
    // Terms published before the codes were named began with the same number (ق-516).
    ...(MONTHLY_CODES in before.limits && MONTHLY_CODES in after.limits
      ? [codesRow(before.limits[MONTHLY_CODES], after.limits[MONTHLY_CODES])]
      : []),
    {
      label: "عمولة طلبات السوق",
      unit: "bps",
      from: before.commissionBps,
      to: after.commissionBps,
    },
    ...PLAN_SWITCH_CODES.map((code) => ({
      label: SWITCH_LABELS[code],
      unit: "switch" as const,
      from: Number(wasOpen[code]),
      to: Number(isOpen[code]),
    })),
  ];
  return rows.filter((row) => row.from !== row.to);
}

/** The subscriptions due soon whose plan has published something since they were made. */
const dueSoon = (now: Date, after: string) => prisma.$queryRaw<Array<{ id: string }>>`
  SELECT s.id FROM merchant_subscriptions s JOIN plan_versions held ON held.id = s.plan_version_id
   WHERE s.status = 'active' AND s.id > ${after}::uuid AND s.paid_through > ${now}
     AND s.paid_through <= ${now}::timestamptz + make_interval(days => ${NOTICE_WINDOW_DAYS}::int)
     AND EXISTS (SELECT 1 FROM plan_versions v
                  WHERE v.plan_id = s.plan_id AND v.version > held.version
                    AND v.created_at <= s.paid_through
                        - make_interval(days => ${RENEWAL_NOTICE_DAYS}::int))
   ORDER BY s.id LIMIT ${BATCH}`;

/** Overlapping passes queue each mail once: the store-less dedupe index (ق-185) keeps the first. */
async function queueFor(subscriptionIds: string[], now: Date) {
  const notices = Array.from((await termsOf(prisma, subscriptionIds, now)).values())
    .filter((terms) => terms.renewal.id !== terms.last.id)
    .map((terms) => ({
      subscriptionId: terms.subscriptionId,
      version: terms.renewal.version,
      payload: {
        from: terms.paidThrough,
        priceBefore: terms.last.monthlyPriceIqd,
        priceAfter: terms.renewal.monthlyPriceIqd,
        changes: termsChanges(terms.last, terms.renewal),
      },
    }));
  if (notices.length === 0) return 0;
  return prisma.$executeRaw`
    INSERT INTO notification_outbox
      (store_id, event_type, recipient_kind, channel, recipient, payload, dedupe_key, updated_at)
    SELECT NULL, 'subscription.renewal_terms', 'account', 'email', m.email,
           n.payload || jsonb_build_object(
             'merchantId', m.id, 'businessName', m.business_name, 'planName', p.name),
           'subscription_renewal_terms:' || s.id || ':' || n.version || ':'
             || floor(extract(epoch FROM s.paid_through))::bigint,
           now()
      FROM jsonb_to_recordset(${JSON.stringify(notices)}::jsonb)
             AS n("subscriptionId" uuid, version int, payload jsonb)
      JOIN merchant_subscriptions s ON s.id = n."subscriptionId"
      JOIN merchants m ON m.id = s.merchant_id AND m.is_active
      JOIN plans p ON p.id = s.plan_id
    ON CONFLICT DO NOTHING`;
}

export async function queueRenewalNotices(now: Date = new Date()) {
  let [queued, after] = [0, "00000000-0000-0000-0000-000000000000"];
  for (;;) {
    const ids = (await dueSoon(now, after)).map((row) => row.id);
    queued += await queueFor(ids, now);
    if (ids.length < BATCH) break;
    after = ids[ids.length - 1];
  }
  return queued;
}
