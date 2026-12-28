/**
 * ق-504, ق-560 — a count that fills with the month: the orders of his stores, and the sales of the
 * till. A merchant hears of it before it is full: a line over his dashboard says it while it is
 * so, and one mail for each of its levels goes to his address, once in a month for the limit he is
 * on. A plan changed within the month is another limit, with its own mails.
 *
 * What counts is what the limit itself counts, in the terms his running period was paid under and
 * under the platform's own ceiling. A plan with no limit on it has nothing to say.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { nextPlan } from "../../../../shared/plans/order-limit.js";
import { isUnlimited } from "../../../../shared/plans/limits.js";
import { activePlanForMerchant, limitsFrom, type PlanFeatureCode } from "./plans.js";
import { platformCapFor } from "./platform-cap.js";
import { termsOf } from "./terms.js";
import { baghdadDay } from "../store-traffic.service.js";

const BATCH = 500;

export interface Meter<Level extends string> {
  /** The plan's limit it is measured against, and the first word of its mails' keys. */
  feature: PlanFeatureCode;
  key: string;
  count: (merchantId: string, now: Date) => Promise<number>;
  /** The same rows of `store_orders o`, for the active subscription `s`, over every merchant. */
  rows: (now: Date) => Prisma.Sql;
  level: (used: number, limit: number) => Level | null;
  /** The mail of a level; one that is not here is said on the dashboard alone. */
  mails: Partial<Record<Level, string>>;
}

export interface MonthNotice<Level extends string> {
  level: Level;
  used: number;
  limit: number;
  planName: string;
  /** The plan that would take him further; null on the largest one. */
  next: { code: string; name: string; limit: number; monthlyPriceIqd: number } | null;
}

/** What the month is measured against: the plans on sale, and the platform's ceiling over them. */
async function ladder(feature: PlanFeatureCode) {
  const [cap, plans] = await Promise.all([
    platformCapFor(prisma, feature),
    prisma.plan.findMany({
      where: { isActive: true, isListed: true },
      select: {
        code: true,
        name: true,
        monthlyPriceIqd: true,
        features: { select: { featureCode: true, limitValue: true } },
      },
    }),
  ]);
  const under = (count: number) => (cap === null ? count : Math.min(count, cap));
  const sold = plans.map(({ features, ...plan }) => {
    const row = features.find((one) => one.featureCode === feature);
    return { ...plan, limits: { [feature]: under(row?.limitValue ?? 0) } };
  });
  return { feature, under, sold };
}

type Ladder = Awaited<ReturnType<typeof ladder>>;

function noticeFor<Level extends string>(
  { feature, under, sold }: Ladder,
  meter: Meter<Level>,
  plan: { name: string; monthlyPriceIqd: number; limit: number },
  used: number
): MonthNotice<Level> | null {
  const limit = under(plan.limit);
  const level = isUnlimited(limit) ? null : meter.level(used, limit);
  if (!level) return null;
  const next = nextPlan(sold, { monthlyPriceIqd: plan.monthlyPriceIqd, limit, used }, feature);
  return {
    level,
    used,
    limit,
    planName: plan.name,
    next: next && {
      code: next.code,
      name: next.name,
      limit: next.limits[feature]!,
      monthlyPriceIqd: next.monthlyPriceIqd,
    },
  };
}

/** His plan; null for an account that is on none, which has no month to fill. */
export const planOf = (merchantId: string, now: Date) =>
  activePlanForMerchant(prisma, merchantId, now).catch((error: unknown) => {
    if (error instanceof HttpError) return null;
    throw error;
  });

/** The line over one merchant's dashboard; null while the month has room. */
export async function monthNotice<Level extends string>(
  meter: Meter<Level>,
  merchantId: string,
  now: Date
) {
  const [plans, plan, used] = await Promise.all([
    ladder(meter.feature),
    planOf(merchantId, now),
    meter.count(merchantId, now),
  ]);
  return plan && noticeFor(plans, meter, { ...plan, limit: plan.limits[meter.feature] }, used);
}

/** The merchants who used any of it this month, how much, and the subscription they are on. */
const monthsUse = (rows: Prisma.Sql, now: Date, after: string) => prisma.$queryRaw<
  Array<{ merchantId: string; subscriptionId: string; planName: string; used: number }>
>`
  WITH used AS (
    SELECT st.merchant_id, count(*)::int AS used
      FROM store_orders o JOIN stores st ON st.id = o.store_id
      LEFT JOIN merchant_subscriptions s ON s.merchant_id = st.merchant_id AND s.status = 'active'
     WHERE ${rows} AND st.merchant_id > ${after}::uuid
     GROUP BY st.merchant_id ORDER BY st.merchant_id LIMIT ${BATCH}
  )
  SELECT u.merchant_id AS "merchantId", u.used, s.id AS "subscriptionId", p.name AS "planName"
    FROM used u
    LEFT JOIN LATERAL (
      SELECT id, plan_id FROM merchant_subscriptions
       WHERE merchant_id = u.merchant_id AND status = 'active'
         AND (ends_at IS NULL OR ends_at > ${now})
       ORDER BY started_at DESC LIMIT 1) s ON true
    LEFT JOIN plans p ON p.id = s.plan_id
   ORDER BY u.merchant_id`;

type MonthRow = Awaited<ReturnType<typeof monthsUse>>[number];

/** Overlapping passes queue each mail once: the store-less dedupe index (ق-185) keeps the first. */
async function queueFor<Level extends string>(
  meter: Meter<Level>,
  rows: MonthRow[],
  plans: Ladder,
  now: Date
) {
  const subscribed = rows.filter((row) => row.subscriptionId);
  const terms = await termsOf(
    prisma,
    subscribed.map((row) => row.subscriptionId),
    now
  );
  const month = baghdadDay(now).slice(0, 7);
  const notices = subscribed.flatMap((row) => {
    const current = terms.get(row.subscriptionId)?.current;
    if (!current) return [];
    const { monthlyPriceIqd, limits } = current;
    const limit = limitsFrom(limits)[meter.feature];
    const notice = noticeFor(
      plans,
      meter,
      { name: row.planName, monthlyPriceIqd, limit },
      row.used
    );
    const event = notice && meter.mails[notice.level];
    if (!event) return [];
    const { level, ...payload } = notice;
    const key = `${meter.key}:${row.merchantId}:${month}:${notice.limit}:${level}`;
    return [{ merchantId: row.merchantId, event, key, payload }];
  });
  if (notices.length === 0) return 0;
  return prisma.$executeRaw`
    INSERT INTO notification_outbox
      (store_id, event_type, recipient_kind, channel, recipient, payload, dedupe_key, updated_at)
    SELECT NULL, n.event, 'account', 'email', m.email,
           n.payload || jsonb_build_object('merchantId', m.id, 'storeName', (
             SELECT CASE WHEN count(*) = 1 THEN min(st.name) END
               FROM stores st WHERE st.merchant_id = m.id)),
           n.key, now()
      FROM jsonb_to_recordset(${JSON.stringify(notices)}::jsonb)
             AS n("merchantId" uuid, event text, key text, payload jsonb)
      JOIN merchants m ON m.id = n."merchantId" AND m.is_active
    ON CONFLICT DO NOTHING`;
}

/** The worker's pass, beside the billing one. */
export async function queueMonthMails<Level extends string>(meter: Meter<Level>, now: Date) {
  const plans = await ladder(meter.feature);
  let [queued, after] = [0, "00000000-0000-0000-0000-000000000000"];
  for (;;) {
    const rows = await monthsUse(meter.rows(now), now, after);
    queued += await queueFor(meter, rows, plans, now);
    if (rows.length < BATCH) return queued;
    after = rows[rows.length - 1].merchantId;
  }
}
