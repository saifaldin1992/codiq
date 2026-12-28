/**
 * ق-504 — a merchant hears that his month is nearly full before his store stops taking orders: at
 * 80% of his plan's orders, and again on reaching them. A line over his dashboard says it while it
 * is so, and one mail for each goes to his address: twice in a month, for the limit he is on. A
 * plan changed within the month is another limit, with its own two.
 *
 * What counts is what the limit itself counts (`monthlyOrderCount`), in the terms his running
 * period was paid under and under the platform's own ceiling.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { type LimitLevel, limitLevel, nextPlan } from "../../../../shared/plans/order-limit.js";
import { activePlanForMerchant, QUOTA_EXEMPT_SOURCES, QUOTA_EXEMPT_STATUSES } from "./plans.js";
import { platformCapFor } from "./platform-cap.js";
import { termsOf } from "./terms.js";
import { countedFromOf } from "./counted-from.js";
import { monthlyOrderCount } from "./usage.js";
import { baghdadDay } from "../store-traffic.service.js";

const BATCH = 500;

export interface OrderLimitNotice {
  level: LimitLevel;
  used: number;
  limit: number;
  planName: string;
  /** The plan that would take him further; null on the largest one. */
  next: { code: string; name: string; orders: number; monthlyPriceIqd: number } | null;
}

/** What the month is measured against: the plans on sale, and the platform's ceiling over them. */
async function ladder() {
  const [cap, plans] = await Promise.all([
    platformCapFor(prisma, "max_monthly_orders"),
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
  const under = (orders: number) => (cap === null ? orders : Math.min(orders, cap));
  const sold = plans.map(({ features, ...plan }) => {
    const row = features.find((feature) => feature.featureCode === "max_monthly_orders");
    return { ...plan, limits: { max_monthly_orders: under(row?.limitValue ?? 0) } };
  });
  return { under, sold };
}

type Ladder = Awaited<ReturnType<typeof ladder>>;

function noticeFor(
  { under, sold }: Ladder,
  plan: { name: string; monthlyPriceIqd: number; orders: number },
  used: number
): OrderLimitNotice | null {
  const limit = under(plan.orders);
  const level = limitLevel(used, limit);
  if (!level) return null;
  const next = nextPlan(sold, { monthlyPriceIqd: plan.monthlyPriceIqd, orders: limit, used });
  return {
    level,
    used,
    limit,
    planName: plan.name,
    next: next && {
      code: next.code,
      name: next.name,
      orders: next.limits.max_monthly_orders,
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
export async function orderLimitNotice(merchantId: string, now = new Date()) {
  const [plans, plan, used] = await Promise.all([
    ladder(),
    planOf(merchantId, now),
    monthlyOrderCount(prisma, merchantId, now),
  ]);
  return plan && noticeFor(plans, { ...plan, orders: plan.limits.max_monthly_orders }, used);
}

/** The merchants who had orders this month, how many, and the subscription they are on. */
const monthsOrders = (now: Date, after: string) => prisma.$queryRaw<
  Array<{ merchantId: string; subscriptionId: string; planName: string; used: number }>
>`
  WITH used AS (
    SELECT st.merchant_id, count(*)::int AS used
      FROM store_orders o JOIN stores st ON st.id = o.store_id
      LEFT JOIN merchant_subscriptions s ON s.merchant_id = st.merchant_id AND s.status = 'active'
     WHERE o.created_at >= ${countedFromOf(now)} AND o.created_at <= ${now}
       AND o.source <> ALL(${[...QUOTA_EXEMPT_SOURCES]}::text[])
       AND o.status <> ALL(${[...QUOTA_EXEMPT_STATUSES]}::text[])
       AND st.merchant_id > ${after}::uuid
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

type MonthRow = Awaited<ReturnType<typeof monthsOrders>>[number];

/** Overlapping passes queue each mail once: the store-less dedupe index (ق-185) keeps the first. */
async function queueFor(rows: MonthRow[], plans: Ladder, now: Date) {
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
    const plan = { name: row.planName, monthlyPriceIqd, orders: limits.max_monthly_orders ?? 0 };
    const notice = noticeFor(plans, plan, row.used);
    if (!notice) return [];
    const { level, ...payload } = notice;
    const key = `order_limit:${row.merchantId}:${month}:${notice.limit}:${level}`;
    return [{ merchantId: row.merchantId, event: `subscription.orders_${level}`, key, payload }];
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
export async function queueOrderLimitMails(now: Date = new Date()) {
  const plans = await ladder();
  let [queued, after] = [0, "00000000-0000-0000-0000-000000000000"];
  for (;;) {
    const rows = await monthsOrders(now, after);
    queued += await queueFor(rows, plans, now);
    if (rows.length < BATCH) return queued;
    after = rows[rows.length - 1].merchantId;
  }
}
