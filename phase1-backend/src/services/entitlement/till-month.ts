/**
 * ق-560 — the till on a plan that counts its sales. The merchant is told with twenty sales left
 * and with five. The sale that fills the month is not refused, nor is any after it on that day:
 * from the day after, a new sale waits for the next month or for a larger plan. A sale made while
 * the till was cut off has already happened and is always written; returns and the closing of the
 * day never ask here.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { isUnlimited } from "../../../../shared/plans/limits.js";
import { planTitle } from "../../../../shared/plans/plan-name.js";
import { salesLevel, type TillLevel } from "../../../../shared/plans/till-month.js";
import { baghdadDay, baghdadDayBounds } from "../store-traffic.service.js";
import { countedFromOf } from "./counted-from.js";
import {
  type Meter,
  monthNotice,
  type MonthNotice,
  planOf,
  queueMonthMails,
} from "./month-meter.js";
import { effectiveLimit } from "./platform-cap.js";
import { monthlySalesCount } from "./usage.js";

const SALES: Meter<TillLevel> = {
  feature: "max_monthly_sales",
  key: "till_month",
  count: (merchantId, now) => monthlySalesCount(prisma, merchantId, now),
  rows: (now) => Prisma.sql`
    o.source = 'pos' AND o.sold_at >= ${countedFromOf(now)} AND o.sold_at <= ${now}`,
  level: salesLevel,
  mails: { near: "subscription.sales_near", last: "subscription.sales_last" },
};

export const queueTillMonthMails = (now = new Date()) => queueMonthMails(SALES, now);

const startOfDay = (now: Date) => baghdadDayBounds(baghdadDay(now)).from;

/** Whether the month was full before today began. */
async function closedToday(merchantId: string, limit: number, now: Date) {
  return (await monthlySalesCount(prisma, merchantId, now, startOfDay(now))) >= limit;
}

/** What the dashboard and the till say of the month; null while it has room, or has no limit. */
export async function tillMonth(
  merchantId: string,
  now = new Date()
): Promise<MonthNotice<TillLevel> | null> {
  const notice = await monthNotice(SALES, merchantId, now);
  if (notice?.level !== "reached") return notice;
  const closed = await closedToday(merchantId, notice.limit, now);
  return closed ? { ...notice, level: "closed" } : notice;
}

/** ق-560: what the till says before a sale is begun; not how many his other stores made. */
export async function monthAtTill(merchantId: string) {
  const month = await tillMonth(merchantId);
  if (month?.level !== "reached" && month?.level !== "closed") return null;
  const { level, limit, next } = month;
  return { closed: level === "closed", limit, next: next?.name ?? null };
}

/** The refusal a new sale would meet today; null while the till sells. */
export async function newSaleRefusal(storeId: string, now = new Date()) {
  const { merchantId } = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  const plan = await planOf(merchantId, now);
  const limit = plan && (await effectiveLimit(prisma, plan, SALES.feature));
  if (limit === null || isUnlimited(limit) || !(await closedToday(merchantId, limit, now)))
    return null;
  const next = (await tillMonth(merchantId, now))?.next;
  const endless = next && isUnlimited(next.limit) ? "، والبيع فيها بلا حد" : "";
  return new HttpError(
    409,
    "TILL_MONTH_FULL",
    `وصل الكاشير إلى حد ${planTitle(plan!.name)}: ${limit} بيعة في الشهر. ` +
      `يعود البيع أول الشهر القادم.` +
      (next ? ` ${planTitle(next.name)} تفتحه الآن${endless}.` : "")
  );
}
