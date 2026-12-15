/**
 * ت-2 — the activity segments the owner approved on 2026-12-14. A purchase is
 * an order that is not cancelled or rejected (the consuming definition of
 * coupon.service.ts): active = a purchase within 90 days, at_risk = the last
 * purchase 90–180 days ago, inactive = the last purchase over 180 days ago,
 * prospect = no purchase at all. The directory filter and the analytics
 * counts both read these, so the two screens cannot disagree.
 */
import { dbForStore } from "../db/tenant-router.js";
import { NON_CONSUMING_STATUSES } from "./coupon.service.js";

type Activity = "active" | "at_risk" | "inactive" | "prospect";

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_DAYS = 90;
const AT_RISK_DAYS = 180;

const purchase = { status: { notIn: [...NON_CONSUMING_STATUSES] } };

/** The Prisma `Customer` filter for one activity segment, measured from `now`. */
export function activityWhere(activity: Activity, now = Date.now()) {
  const activeSince = new Date(now - ACTIVE_DAYS * DAY_MS);
  const atRiskSince = new Date(now - AT_RISK_DAYS * DAY_MS);
  const since = (gte: Date) => ({ ...purchase, createdAt: { gte } });
  switch (activity) {
    case "active":
      return { orders: { some: since(activeSince) } };
    case "at_risk":
      return {
        AND: [{ orders: { some: since(atRiskSince) } }, { orders: { none: since(activeSince) } }],
      };
    case "inactive":
      return { AND: [{ orders: { some: purchase } }, { orders: { none: since(atRiskSince) } }] };
    case "prospect":
      return { orders: { none: purchase } };
  }
}

/** The row's own label, from its newest purchase (null when it has none). */
export function activityOf(lastPurchaseAt: Date | null, now = Date.now()): Activity {
  if (!lastPurchaseAt) return "prospect";
  const age = now - lastPurchaseAt.getTime();
  if (age <= ACTIVE_DAYS * DAY_MS) return "active";
  if (age <= AT_RISK_DAYS * DAY_MS) return "at_risk";
  return "inactive";
}

/** The `select` that reads a customer's newest purchase for `activityOf`. */
export const lastPurchaseSelect = {
  orders: {
    where: purchase,
    select: { createdAt: true },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
};

/**
 * ع-10: per customer, the first purchase and the average purchase (whole dinars), in one grouped
 * read for a directory page. A customer with no purchase is simply absent from the map.
 */
export async function purchaseStats(storeId: string, customers: { id: string }[]) {
  if (customers.length === 0) return new Map<string, PurchaseStats>();
  const db = await dbForStore(storeId);
  const rows = await db.storeOrder.groupBy({
    by: ["customerId"],
    where: { storeId, customerId: { in: customers.map((customer) => customer.id) }, ...purchase },
    _min: { createdAt: true },
    _avg: { totalIqd: true },
  });
  return new Map<string, PurchaseStats>(
    rows.map((row) => [
      row.customerId as string,
      {
        firstOrderAt: row._min.createdAt,
        averageOrderIqd: row._avg.totalIqd === null ? null : Math.round(row._avg.totalIqd),
      },
    ])
  );
}

type PurchaseStats = { firstOrderAt: Date | null; averageOrderIqd: number | null };

/** What a directory row says for a customer who has not bought yet. */
export const NO_PURCHASE: PurchaseStats = { firstOrderAt: null, averageOrderIqd: null };
