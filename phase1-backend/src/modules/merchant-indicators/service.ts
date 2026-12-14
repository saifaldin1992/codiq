/**
 * Ideas study ج-3 — the home page's indicators over a window, beside the same indicators for
 * the window of equal length just before it, so every number answers «better or worse?».
 *
 * Platform-carried orders only (a counter sale has its own report), PLACED in the window — the
 * axis every other home card uses:
 *
 *   realised       completed orders: the money that arrived;
 *   upcoming       orders still on their way (new → out for delivery): the money coming;
 *   average basket every real order (not cancelled or rejected), whatever its state;
 *   delivery hours from placing to the FIRST «completed» event, over the completed ones;
 *   new customers  a customer whose first real order at this store is inside the window;
 *   returning      a customer with a real order inside AND one before it;
 *   late           a real order not completed within the store's days of placing (Baghdad, or
 *                  elsewhere — owner decision 2026-12-14), over the orders already due: the
 *                  completed ones and the open ones whose deadline has passed.
 *
 * Windows are half-open [from, to): the previous window ends exactly where this one starts, so
 * no order is counted in both.
 */
import { Prisma } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import { NON_CONSUMING_STATUSES } from "../../services/analytics.service.js";
import { homeRange } from "../../services/merchant-home.service.js";

const UPCOMING = ["new", "processing", "preparation", "out_for_delivery"] as const;
const NOT_REAL = Prisma.join([...NON_CONSUMING_STATUSES]);

type Row = {
  realised_iqd: bigint;
  realised_orders: number;
  upcoming_iqd: bigint;
  upcoming_orders: number;
  average_basket_iqd: number | null;
  delivery_hours: number | null;
  new_customers: number;
  returning_customers: number;
  late_orders: number;
  due_orders: number;
};

/** The window's orders (`w`), the real ones, their shoppers, each judged on time or late. */
function windowCtes(storeId: string, from: Date, to: Date, now: Date) {
  return Prisma.sql`
    WITH w AS (
      SELECT o.id, o.status, o.total_iqd, o.customer_id, o.created_at,
             o.created_at + make_interval(days => CASE
               WHEN o.shipping_governorate IN ('Baghdad', 'بغداد') THEN s.late_after_days_baghdad
               ELSE s.late_after_days_other END) AS due_at
        FROM store_orders o JOIN stores s ON s.id = o.store_id
       WHERE o.store_id = ${storeId}::uuid AND o.source <> 'pos'
         AND o.created_at >= ${from} AND o.created_at < ${to}
    ), real_orders AS (
      SELECT * FROM w WHERE status NOT IN (${NOT_REAL})
    ), shoppers AS (
      SELECT DISTINCT customer_id,
             EXISTS (
               SELECT 1 FROM store_orders p
                WHERE p.store_id = ${storeId}::uuid AND p.customer_id = real_orders.customer_id
                  AND p.source <> 'pos' AND p.status NOT IN (${NOT_REAL})
                  AND p.created_at < ${from}
             ) AS came_back
        FROM real_orders WHERE customer_id IS NOT NULL
    ), timeliness AS (
      SELECT r.status, r.due_at, (
               SELECT MIN(e.created_at) FROM order_status_events e
                WHERE e.store_id = ${storeId}::uuid AND e.order_id = r.id
                  AND e.to_status = 'completed'
             ) AS done_at
        FROM real_orders r
    ), judged AS (
      SELECT (done_at > due_at OR (done_at IS NULL AND status IN (${Prisma.join([...UPCOMING])})
                AND due_at <= ${now})) AS late,
             (done_at IS NOT NULL OR status = 'completed' OR due_at <= ${now}) AS due
        FROM timeliness
    )
  `;
}

async function windowIndicators(storeId: string, from: Date, to: Date, now: Date) {
  const db = await dbForStore(storeId);
  const [row] = await db.$queryRaw<Row[]>(Prisma.sql`
    ${windowCtes(storeId, from, to, now)}
    SELECT
      (SELECT COALESCE(SUM(total_iqd), 0) FROM w WHERE status = 'completed')::bigint
        AS realised_iqd,
      (SELECT COUNT(*) FROM w WHERE status = 'completed')::int AS realised_orders,
      (SELECT COALESCE(SUM(total_iqd), 0) FROM w WHERE status IN (${Prisma.join([...UPCOMING])}))
        ::bigint AS upcoming_iqd,
      (SELECT COUNT(*) FROM w WHERE status IN (${Prisma.join([...UPCOMING])}))::int
        AS upcoming_orders,
      (SELECT ROUND(AVG(total_iqd)) FROM real_orders)::float AS average_basket_iqd,
      (SELECT ROUND((AVG(EXTRACT(EPOCH FROM (done.at - w.created_at))) / 3600)::numeric, 1)
         FROM w
         JOIN LATERAL (
           SELECT MIN(e.created_at) AS at FROM order_status_events e
            WHERE e.store_id = ${storeId}::uuid AND e.order_id = w.id AND e.to_status = 'completed'
         ) done ON done.at IS NOT NULL
        WHERE w.status = 'completed')::float AS delivery_hours,
      (SELECT COUNT(*) FROM shoppers WHERE NOT came_back)::int AS new_customers,
      (SELECT COUNT(*) FROM shoppers WHERE came_back)::int AS returning_customers,
      (SELECT COUNT(*) FROM judged WHERE late)::int AS late_orders,
      (SELECT COUNT(*) FROM judged WHERE due OR late)::int AS due_orders
  `);
  return toIndicators(row);
}

function toIndicators(row: Row | undefined) {
  const late = row?.late_orders ?? 0;
  const due = row?.due_orders ?? 0;
  return {
    realisedIqd: Number(row?.realised_iqd ?? 0),
    realisedOrders: row?.realised_orders ?? 0,
    upcomingIqd: Number(row?.upcoming_iqd ?? 0),
    upcomingOrders: row?.upcoming_orders ?? 0,
    averageBasketIqd: row?.average_basket_iqd ?? null,
    deliveryHours: row?.delivery_hours ?? null,
    newCustomers: row?.new_customers ?? 0,
    returningCustomers: row?.returning_customers ?? 0,
    lateOrders: late,
    dueOrders: due,
    latePercent: due ? Math.round((late / due) * 1000) / 10 : null,
  };
}

/** The window the home page shows, and the one of equal length just before it. */
export async function homeIndicators(
  storeId: string,
  query: Record<string, unknown>,
  now: Date = new Date()
) {
  const { from, to } = homeRange(query, now);
  const previousFrom = new Date(from.valueOf() - (to.valueOf() - from.valueOf()));
  const [current, previous] = await Promise.all([
    windowIndicators(storeId, from, to, now),
    windowIndicators(storeId, previousFrom, from, now),
  ]);
  return {
    period: { from, to },
    previousPeriod: { from: previousFrom, to: from },
    current,
    previous,
  };
}

/** ج-3: the two lateness thresholds the merchant edits. */
export async function lateOrderDays(storeId: string) {
  const db = await dbForStore(storeId);
  const store = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { lateAfterDaysBaghdad: true, lateAfterDaysOther: true },
  });
  return { baghdadDays: store.lateAfterDaysBaghdad, otherDays: store.lateAfterDaysOther };
}

export async function setLateOrderDays(
  storeId: string,
  input: { baghdadDays: number; otherDays: number }
) {
  const db = await dbForStore(storeId);
  await db.store.update({
    where: { id: storeId },
    data: { lateAfterDaysBaghdad: input.baghdadDays, lateAfterDaysOther: input.otherDays },
  });
  return lateOrderDays(storeId);
}
