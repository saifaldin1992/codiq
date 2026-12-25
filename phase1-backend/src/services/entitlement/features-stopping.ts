/**
 * ق-437, ق-511 — what happens to the features a smaller plan does not open.
 *
 * On the move, each one that was open gets a day, FEATURES_STOP_DAYS away, written on the new
 * subscription (`features_stopping`). Until that day it is open as before (plans.ts), and the
 * merchant is told by one mail and a line over his dashboard. From that day it stops where it is
 * used (`featureStopped`); what he set up is never touched, so a plan that opens it again brings
 * it back as it was. A second smaller plan keeps the first day.
 *
 * A subscription with no days — a free month that ended, a plan he has always had — stops nothing.
 */
import type { Prisma } from "@prisma/client";
import { switchesFrom, SWITCH_LABELS } from "./plans.js";
import { PLAN_SWITCH_CODES, type PlanSwitchCode } from "../../../../shared/plans/switches.js";
import { currentTerms } from "./plans.js";
import { stoppingDays, type StoppingDays } from "./stopping-days.js";
import { subscriptionTerms } from "./terms.js";

const FEATURES_STOP_DAYS = 7;
const DAY_MS = 86_400_000;

/** The days the move to `planId` starts, or carries over; and which of them are new. */
export async function featuresToStop(
  tx: Prisma.TransactionClient,
  current: { id: string } | null,
  planId: string,
  now: Date
) {
  const days: StoppingDays = {};
  const fresh: PlanSwitchCode[] = [];
  if (!current) return { days, fresh };
  const held = await tx.merchantSubscription.findUniqueOrThrow({
    where: { id: current.id },
    select: { featuresStopping: true },
  });
  const had = switchesFrom((await subscriptionTerms(tx, current.id, now)).current.limits);
  const opens = switchesFrom((await currentTerms(tx, planId)).limits);
  const already = stoppingDays(held.featuresStopping);
  for (const code of PLAN_SWITCH_CODES) {
    if (opens[code]) continue;
    if (had[code]) {
      days[code] = new Date(now.valueOf() + FEATURES_STOP_DAYS * DAY_MS);
      fresh.push(code);
    } else if (already[code]) days[code] = already[code];
  }
  return { days, fresh };
}

/** One mail, with the move itself: it commits, or fails, together with it. */
export async function mailFeaturesStopping(
  tx: Prisma.TransactionClient,
  merchantId: string,
  planName: string,
  { days, fresh }: Awaited<ReturnType<typeof featuresToStop>>
) {
  if (fresh.length === 0) return;
  const merchant = await tx.merchant.findUniqueOrThrow({
    where: { id: merchantId },
    select: { email: true },
  });
  await tx.notificationOutbox.create({
    data: {
      eventType: "subscription.features_stopping",
      recipientKind: "account",
      channel: "email",
      recipient: merchant.email,
      payload: {
        merchantId,
        planName,
        features: fresh.map((code) => SWITCH_LABELS[code]),
        stopsAt: days[fresh[0]]!.toISOString(),
      },
    },
  });
}

/** The line over his dashboard: the features still open and the day they stop, soonest first. */
export function stoppingNotice(days: StoppingDays, now: Date) {
  const byDay = new Map<string, string[]>();
  for (const code of PLAN_SWITCH_CODES) {
    const day = days[code];
    if (!day || day <= now) continue;
    const key = day.toISOString();
    byDay.set(key, [...(byDay.get(key) ?? []), SWITCH_LABELS[code]]);
  }
  const rows = Array.from(byDay, ([stopsAt, features]) => ({ stopsAt, features }));
  return rows.length ? rows.sort((a, b) => a.stopsAt.localeCompare(b.stopsAt)) : null;
}
