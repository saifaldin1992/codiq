/**
 * ق-365 — «موثوقيّة الزبون»: how often a phone took its parcels, across the WHOLE platform.
 *
 * The owner's decision: exclusive to the top plan, a percentage and counts — never which stores,
 * what was bought, or the stores' names. It reads every store's orders, so it goes through the
 * router's cross-store client (`dbForPlatformDesk`): a store moved to a dedicated cell is not
 * counted until that move answers where cross-store reads go (ADR-007 §6).
 *
 * What counts, and why it is fair to the customer:
 *   delivered   — a delivery order that reached «completed» (a later return does not undo it);
 *   refused     — turned back AT THE DOOR for a reason that is HIS doing (refused, unreachable,
 *                 not there, wrong address, no money) — never a late courier or a damaged item;
 *   returnedAfter — brought back after the hand-over because he changed his mind.
 * An order the number's owner said is not his is not on his record (ق-515).
 * Only delivery orders count: a counter sale or a pick-up is «completed» without a door.
 * A store whose own door refusals are implausible (more than half of 20 or more) is not
 * believed: its refusals are left out, so one store cannot blacken a number on its own.
 * Fewer than 3 delivered-or-refused orders is «زبون جديد», not 0% or 100%.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { activePlanForMerchant } from "../entitlement/plans.js";
import { CUSTOMER_FAULT_REASONS } from "../../../../shared/orders/return-reasons.js";
import { notDisputed } from "./number-marks.js";
import type { ReliabilityRecord } from "../../../../shared/customers/reliability.js";

export const MIN_RATED = 3;
export const DAILY_LOOKUPS = 100;
const DOUBTED_STORE = { minOrders: 20, refusedShare: 0.5 };

type Row = { orders: number; delivered: number; refused: number; returned_after: number };

/** The record of one E.164 phone; a phone the platform never saw is a new customer. */
export async function reliabilityOf(phone: string): Promise<ReliabilityRecord> {
  const door = CUSTOMER_FAULT_REASONS.door as string[];
  const after = CUSTOMER_FAULT_REASONS.after as string[];
  const [row] = await dbForPlatformDesk().$queryRaw<Row[]>(Prisma.sql`
    WITH his AS (
      SELECT o.id, o.store_id
        FROM customer_identities i
        JOIN customers c ON c.identity_id = i.id
        JOIN store_orders o ON o.customer_id = c.id AND o.store_id = c.store_id
       WHERE i.phone_normalized = ${phone}
         AND o.source <> 'pos' AND o.fulfilment = 'delivery' AND ${notDisputed}
    ), outcome AS (
      SELECT h.id, h.store_id,
        COALESCE(bool_or(e.to_status = 'completed'), false) AS delivered,
        COALESCE(bool_or(e.from_status = 'out_for_delivery' AND e.to_status = 'returned'
          AND e.reason_code = ANY(${door}::text[])), false) AS refused,
        COALESCE(bool_or(e.from_status = 'completed' AND e.to_status = 'returned'
          AND e.reason_code = ANY(${after}::text[])), false) AS returned_after
        FROM his h
        LEFT JOIN order_status_events e ON e.order_id = h.id AND e.store_id = h.store_id
       GROUP BY h.id, h.store_id
    ), doubted AS (
      SELECT e.store_id
        FROM order_status_events e
       WHERE e.store_id IN (SELECT store_id FROM his)
         AND (e.to_status = 'completed' OR (e.from_status = 'out_for_delivery'
           AND e.to_status = 'returned' AND e.reason_code = ANY(${door}::text[])))
       GROUP BY e.store_id
      HAVING count(*) >= ${DOUBTED_STORE.minOrders}
         AND count(*) FILTER (WHERE e.to_status = 'returned')
             > count(*) * ${DOUBTED_STORE.refusedShare}
    )
    SELECT count(*)::int AS orders,
      count(*) FILTER (WHERE delivered)::int AS delivered,
      count(*) FILTER (WHERE refused
        AND store_id NOT IN (SELECT store_id FROM doubted))::int AS refused,
      count(*) FILTER (WHERE returned_after
        AND store_id NOT IN (SELECT store_id FROM doubted))::int AS returned_after
      FROM outcome`);
  const { orders, delivered, refused } = row ?? { orders: 0, delivered: 0, refused: 0 };
  const returnedAfter = row?.returned_after ?? 0;
  const reached = delivered + refused;
  if (reached < MIN_RATED)
    return {
      rated: false,
      receivedPercent: null,
      level: null,
      orders,
      delivered,
      refused,
      returnedAfter,
    };
  const receivedPercent = Math.round((delivered / reached) * 100);
  const level = receivedPercent >= 85 ? "trusted" : receivedPercent >= 60 ? "caution" : "risky";
  return { rated: true, receivedPercent, level, orders, delivered, refused, returnedAfter };
}

/** Does this store's plan open the record? */
export async function reliabilityOpen(merchantId: string) {
  return (await activePlanForMerchant(prisma, merchantId)).switches.customer_reliability;
}

/** Beside an order the store received: no allowance spent, nothing written. */
export async function reliabilityForOrder(merchantId: string, phone: string | null | undefined) {
  if (!phone || !(await reliabilityOpen(merchantId))) return null;
  return reliabilityOf(phone);
}

/** ق-420: numbers that are nobody's any more. The daily allowance keeps its count of look-ups. */
export async function forgetPhoneRecord(tx: Prisma.TransactionClient, phones: string[]) {
  await tx.$executeRaw`
    DELETE FROM customer_identities WHERE phone_normalized = ANY(${phones}::text[])`;
  await tx.$executeRaw`
    UPDATE customer_reliability_lookups SET phone_normalized = NULL
     WHERE phone_normalized = ANY(${phones}::text[])`;
}
