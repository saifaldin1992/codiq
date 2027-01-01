/**
 * ق-504 — the month's orders: a merchant hears that his month is nearly full before his store
 * stops taking orders, at 80% of his plan's orders and again on reaching them.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { type LimitLevel, limitLevel } from "../../../../shared/plans/order-limit.js";
import { QUOTA_EXEMPT_SOURCES, QUOTA_EXEMPT_STATUSES } from "./plans.js";
import { countedFromOf } from "./counted-from.js";
import { type Meter, monthNotice, queueMonthMails } from "./month-meter.js";
import { monthlyOrderCount } from "./usage.js";

const ORDERS: Meter<LimitLevel> = {
  feature: "max_monthly_orders",
  key: "order_limit",
  count: (merchantId, now) => monthlyOrderCount(prisma, merchantId, now),
  rows: (now) => Prisma.sql`
    o.created_at >= ${countedFromOf(now)} AND o.created_at <= ${now}
    AND o.source <> ALL(${[...QUOTA_EXEMPT_SOURCES]}::text[])
    AND o.status <> ALL(${[...QUOTA_EXEMPT_STATUSES]}::text[])`,
  level: limitLevel,
  mails: { near: "subscription.orders_near", reached: "subscription.orders_reached" },
};

export const orderLimitNotice = (merchantId: string, now = new Date()) =>
  monthNotice(ORDERS, merchantId, now);

export const queueOrderLimitMails = (now = new Date()) => queueMonthMails(ORDERS, now);
