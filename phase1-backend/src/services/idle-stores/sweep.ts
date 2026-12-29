/**
 * ق-562 — the worker's pass over the stores of the free plan that nobody uses.
 *
 * Ninety days of the calendar in Baghdad with no sign-in, no order and no sale at the till, and
 * the store is out of its shoppers' sight. Its merchant is told a week before, and the day he was
 * told is the day it goes: a store is never put away without that week. What happens meanwhile —
 * somebody enters, an order arrives, the plan is another — wins over it.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { logger } from "../../logging/logger.js";
import { IDLE_STORE } from "../../../../shared/plans/idle-store.js";
import { DEFAULT_PLAN_CODE } from "../entitlement/subscribe.js";
import { baghdadDay, baghdadDayBounds, daysBefore } from "../store-traffic.service.js";

const BATCH = 200;
const FIRST = "00000000-0000-0000-0000-000000000000";

const daysAfter = (day: string, count: number) => daysBefore(day, -count);
/** A calendar day as a `date` column holds it. */
const dateOf = (day: string) => new Date(`${day}T00:00:00Z`);

interface Quiet {
  id: string;
  name: string;
  email: string;
  merchantId: string;
  lastEnteredAt: Date;
  hidesOn: Date | null;
  /** The last sign-in, order or sale; or the day the free plan began, when that is later. */
  last: Date;
}

/** The stores shoppers see on the free plan, nobody signed in to since `before`. */
const quietStores = (before: Date, among: Prisma.Sql, after: string) => prisma.$queryRaw<Quiet[]>`
  SELECT st.id, st.name, m.email, m.id AS "merchantId", st.last_entered_at AS "lastEnteredAt",
         st.idle_hides_on AS "hidesOn",
         GREATEST(st.last_entered_at, sub.started_at, (
           SELECT max(o.created_at) FROM store_orders o WHERE o.store_id = st.id)) AS last
    FROM stores st
    JOIN merchants m ON m.id = st.merchant_id AND m.is_active
    JOIN merchant_subscriptions sub ON sub.merchant_id = m.id AND sub.status = 'active'
    JOIN plans p ON p.id = sub.plan_id AND p.code = ${DEFAULT_PLAN_CODE}
   WHERE st.is_active AND st.last_entered_at < ${before} AND ${among} AND st.id > ${after}::uuid
   ORDER BY st.id LIMIT ${BATCH}`;

/** Each quiet store in turn; one store's failure does not stop the others. */
async function forEachQuiet(
  before: Date,
  among: Prisma.Sql,
  act: (store: Quiet) => Promise<boolean>
) {
  let [done, after] = [0, FIRST];
  for (;;) {
    const stores = await quietStores(before, among, after);
    for (const store of stores) {
      after = store.id;
      try {
        if (await act(store)) done += 1;
      } catch (error) {
        logger.error("job.row_failed", { job: "idle-stores", storeId: store.id, err: error });
      }
    }
    if (stores.length < BATCH) return done;
  }
}

/** Nobody has entered since it was read: the write that finds otherwise changes nothing. */
const asRead = ({ id, lastEnteredAt, hidesOn }: Quiet) => ({
  ...{ id, lastEnteredAt, idleHidesOn: hidesOn, isActive: true },
});

/** One mail to its merchant, and the day it names written beside the store. */
const tell = (store: Quiet, day: string) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.store.updateMany({
      where: asRead(store),
      data: { idleHidesOn: dateOf(day) },
    });
    if (!count) return false;
    const { merchantId, id: storeId, name: storeName, email: recipient } = store;
    await tx.notificationOutbox.create({
      data: {
        ...{ eventType: "subscription.store_idle", recipientKind: "account", channel: "email" },
        recipient,
        payload: { merchantId, storeId, storeName, since: baghdadDay(store.last), on: day },
      },
    });
    return true;
  });

export async function sweepIdleStores(now: Date = new Date()) {
  const today = baghdadDay(now);
  const { days, noticeDays } = IDLE_STORE;
  const endOf = (day: string) => baghdadDayBounds(day).to;
  const quietBefore = endOf(daysBefore(today, days - noticeDays));
  const hidden = await forEachQuiet(
    quietBefore,
    Prisma.sql`st.idle_hides_on <= ${today}::date`,
    async (store) => {
      const goes = daysAfter(baghdadDay(store.last), days) <= today;
      const data = goes ? { idleHiddenAt: now } : { idleHidesOn: null };
      const { count } = await prisma.store.updateMany({ where: asRead(store), data });
      return goes && count > 0;
    }
  );
  const told = await forEachQuiet(
    quietBefore,
    Prisma.sql`st.idle_hides_on IS NULL`,
    async (store) => {
      if (store.last >= quietBefore) return false;
      const [due, week] = [daysAfter(baghdadDay(store.last), days), daysAfter(today, noticeDays)];
      return tell(store, due > week ? due : week);
    }
  );
  return { told, hidden };
}
