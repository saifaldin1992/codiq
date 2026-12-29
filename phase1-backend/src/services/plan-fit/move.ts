/**
 * ق-559 — what a merchant's move to another plan starts.
 *
 * A smaller plan's month is whole from the day of the move, and FIT_DAYS after it what the plan
 * has no room for is put away: the days in which he chooses what stays. A free month has had its
 * week already, and what it leaves is put away on the move itself (`landOnFree`). A plan with more
 * room gives back, at once, what it has room for, and what he chose for the smaller one is asked
 * afresh. Moving up within the month keeps the day his count began, and a day already set stays.
 */
import type { Prisma } from "@prisma/client";
import { trialMonthEnds } from "../../../../shared/plans/trial.js";
import { codesIn, currentTerms, limitsFrom, PLAN_FEATURE_CODES } from "../entitlement/plans.js";
import { subscriptionTerms } from "../entitlement/terms.js";
import { backWithPlan } from "../idle-stores/entered.js";
import { fitToRoom, giveBackWhatFits } from "./apply.js";
import { choiceOf, forgetChoice } from "./choice.js";
import { mailPlanFit } from "./mail.js";
import { roomIn } from "./room.js";

type Tx = Prisma.TransactionClient;
type Terms = Record<string, number>;

const FIT_DAYS = 7;
const DAY_MS = 86_400_000;

/** Whether the terms he moves to count fewer of anything than those he had. */
function smaller(had: { code: string; terms: Terms }, next: { code: string; terms: Terms }) {
  const [before, after] = [limitsFrom(had.terms), limitsFrom(next.terms)];
  return (
    PLAN_FEATURE_CODES.some((code) => after[code] < before[code]) ||
    codesIn(next.terms, next.code) < codesIn(had.terms, had.code)
  );
}

/** The last day of a free month's own week, while he is inside it. */
export function trialWeekEnds(endsAt: Date | null, now: Date) {
  return endsAt && endsAt > now && trialMonthEnds(endsAt) <= now ? endsAt : null;
}

/** The two days the new subscription is written with. */
export async function daysAfterMove(
  tx: Tx,
  current: { id: string; endsAt: Date | null; plan: { code: string } } | null,
  next: { id: string; code: string },
  now: Date
) {
  if (!current) return { smaller: false, larger: false, countsFrom: null, fitsOn: null };
  const held = await tx.merchantSubscription.findUniqueOrThrow({
    where: { id: current.id },
    select: { countsFrom: true, fitsOn: true },
  });
  const had = {
    code: current.plan.code,
    terms: (await subscriptionTerms(tx, current.id, now)).current.limits,
  };
  const has = { code: next.code, terms: (await currentTerms(tx, next.id)).limits };
  const larger = smaller(has, had);
  if (!smaller(had, has)) return { smaller: false, larger, ...held };
  const week = new Date(now.valueOf() + FIT_DAYS * DAY_MS);
  const fitsOn = trialWeekEnds(current.endsAt, now) ?? week;
  return { smaller: true, larger, countsFrom: now, fitsOn };
}

/** After the new subscription is written, in its transaction. */
export async function settleAfterMove(
  tx: Tx,
  merchantId: string,
  plan: { id: string; name: string },
  days: { smaller: boolean; larger: boolean; fitsOn: Date | null },
  now: Date
) {
  const room = await roomIn(tx, (await currentTerms(tx, plan.id)).limits);
  if (days.larger) await forgetChoice(tx, merchantId);
  await giveBackWhatFits(tx, merchantId, room, now);
  await backWithPlan(tx, merchantId); // ق-562
  if (days.smaller && days.fitsOn)
    await mailPlanFit(tx, merchantId, { planName: plan.name, room, day: days.fitsOn });
}

/** The free month and its week are over: what the free plan has no room for goes with the move. */
export async function landOnFree(tx: Tx, merchantId: string, freePlanId: string, now: Date) {
  const room = await roomIn(tx, (await currentTerms(tx, freePlanId)).limits);
  await fitToRoom(tx, merchantId, { room, chosen: await choiceOf(tx, merchantId), now });
  await forgetChoice(tx, merchantId);
}
