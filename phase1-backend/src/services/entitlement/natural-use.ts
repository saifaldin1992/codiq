/**
 * ق-558 — «بلا حد» is for a store's ordinary use. A merchant on a plan with no limit on orders who
 * passes NATURAL_USE_ORDERS in a month is told to the owner, once in that month, so that they agree
 * on «المخصصة» together. Nothing of his stops, and he is not written to. A plan agreed with one
 * merchant already is not among the prices, and brings no mail.
 */
import { prisma } from "../../db/prisma.js";
import {
  BY_AGREEMENT_PLAN,
  NATURAL_USE_ORDERS,
  UNLIMITED,
} from "../../../../shared/plans/limits.js";
import { baghdadDay } from "../store-traffic.service.js";
import { QUOTA_EXEMPT_SOURCES, QUOTA_EXEMPT_STATUSES } from "./plans.js";
import { versionInForce } from "./terms.js";
import { countedFromOf } from "./counted-from.js";

/** Overlapping passes queue each mail once: the store-less dedupe index (ق-185) keeps the first. */
export const queueNaturalUseMails = (now: Date = new Date()) => prisma.$executeRaw`
  WITH heavy AS (
    SELECT st.merchant_id, count(*)::int AS used
      FROM store_orders o JOIN stores st ON st.id = o.store_id
      LEFT JOIN merchant_subscriptions s ON s.merchant_id = st.merchant_id AND s.status = 'active'
     WHERE o.created_at >= ${countedFromOf(now)} AND o.created_at <= ${now}
       AND o.source <> ALL(${[...QUOTA_EXEMPT_SOURCES]}::text[])
       AND o.status <> ALL(${[...QUOTA_EXEMPT_STATUSES]}::text[])
     GROUP BY st.merchant_id HAVING count(*) >= ${NATURAL_USE_ORDERS}
  ), told AS (
    SELECT m.id, m.business_name, h.used, p.name AS plan_name
      FROM heavy h
      JOIN merchants m ON m.id = h.merchant_id
      JOIN merchant_subscriptions s ON s.merchant_id = m.id AND s.status = 'active'
      JOIN plans p ON p.id = s.plan_id AND p.is_listed AND p.code <> ${BY_AGREEMENT_PLAN}
      JOIN plan_versions v ON v.id = ${versionInForce(now)}
     WHERE (v.limits ->> 'max_monthly_orders')::bigint >= ${UNLIMITED}
  )
  INSERT INTO notification_outbox
    (store_id, event_type, recipient_kind, channel, recipient, payload, dedupe_key, updated_at)
  SELECT NULL, 'platform.natural_use_passed', 'account', 'email', o.email,
         jsonb_build_object('merchant', t.business_name, 'planName', t.plan_name, 'used', t.used,
                            'path', '/platform/dashboard/merchants'),
         'natural_use:' || t.id || ':' || ${baghdadDay(now).slice(0, 7)} || ':' || o.id, now()
    FROM told t CROSS JOIN platform_owners o
   WHERE o.is_active
  ON CONFLICT DO NOTHING`;
