/**
 * ق-561 — the first hundred merchants who pay (shared/plans/first-offer.ts).
 *
 * A seat is a payment: a merchant's first, for «باقة 45» by the month, whose money came no later
 * than the seventh day after his free month. The day is the day the money came, not the day it was
 * written down, so a payment recorded late keeps its place; one whose money came on a day before
 * the seats were full has a seat even when it is recorded after. Within a day the order is the one
 * they were written in. A payment taken back gives its seat back.
 * The offer's price is for the months that begin in the two after the first one bought.
 */
import { Prisma } from "@prisma/client";
import { FIRST_OFFER, type FirstOfferView } from "../../../../shared/plans/first-offer.js";
import { trialEnds, TRIAL_PLAN_CODE } from "../../../../shared/plans/trial.js";
import { baghdadDay } from "../store-traffic.service.js";
import { addMonths } from "./add-months.js";
import type { DbClient } from "./plans.js";
import type { SubscriptionTerms } from "./terms.js";

/** The payments that stand, none of them taken back. */
const PAID = Prisma.sql`
  subscription_payments p WHERE NOT EXISTS (
    SELECT 1 FROM subscription_payment_corrections c WHERE c.payment_id = p.id)`;

/** Where a merchant stands to the offer. */
interface Standing {
  merchantId: string;
  paid: boolean;
  /** The day his first month at the offer's price began. */
  heldFrom: Date | null;
  /** The day his free month began; null where he had none. */
  trialFrom: Date | null;
}

async function standingsOf(client: DbClient, merchantIds: string[]) {
  const rows = await client.$queryRaw<Standing[]>`
    SELECT m.id AS "merchantId",
           EXISTS (SELECT 1 FROM ${PAID} AND p.merchant_id = m.id AND p.amount_iqd > 0) AS "paid",
           (SELECT min(p.period_from) FROM ${PAID} AND p.merchant_id = m.id
               AND p.offer_months > 0) AS "heldFrom",
           (SELECT min(s.started_at)
              FROM merchant_subscriptions s JOIN plans t ON t.id = s.plan_id
             WHERE s.merchant_id = m.id AND t.code = ${TRIAL_PLAN_CODE}
               AND s.ends_at IS NOT NULL AND s.paid_through IS NULL) AS "trialFrom"
      FROM merchants m WHERE m.id = ANY(${merchantIds}::uuid[])`;
  return new Map(rows.map((row) => [row.merchantId, row]));
}

/** The last day his first payment may come: a free month he left early ends when it would have. */
const lastDay = ({ paid, heldFrom, trialFrom }: Standing) =>
  paid || heldFrom || !trialFrom ? null : trialEnds(trialFrom);

function inTime(standing: Standing, paidAt: Date): boolean {
  const last = lastDay(standing);
  return last !== null && baghdadDay(paidAt) <= baghdadDay(last);
}

const priceEnds = (heldFrom: Date) => addMonths(heldFrom, FIRST_OFFER.months);

/** Two payments for the last seat at once: the second waits here and counts the first. */
async function seatFor(client: DbClient, paidAt: Date): Promise<boolean> {
  await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('first-offer'))`;
  const [{ before }] = await client.$queryRaw<[{ before: number }]>`
    SELECT count(DISTINCT p.merchant_id)::int AS before FROM ${PAID}
       AND p.offer_months > 0
       AND (p.paid_at AT TIME ZONE 'Asia/Baghdad')::date <= ${baghdadDay(paidAt)}::date`;
  return before < FIRST_OFFER.seats;
}

interface Bought {
  planCode: string;
  monthlyPriceIqd: number;
  months: number;
  from: Date;
  anchorDay: number;
  paidAt: Date;
}

/** How many of the months bought are at the offer's price; the first of them. */
export async function monthsAtOffer(client: DbClient, merchantId: string, bought: Bought) {
  const { planCode, monthlyPriceIqd, months, from, anchorDay, paidAt } = bought;
  const inPlan = planCode === FIRST_OFFER.planCode && months < 12;
  if (!inPlan || monthlyPriceIqd <= FIRST_OFFER.monthlyPriceIqd) return 0;
  const standing = (await standingsOf(client, [merchantId])).get(merchantId);
  if (!standing) return 0;
  if (!standing.heldFrom)
    return inTime(standing, paidAt) && (await seatFor(client, paidAt))
      ? Math.min(months, FIRST_OFFER.months)
      : 0;
  const ends = priceEnds(standing.heldFrom);
  let count = 0;
  while (count < months && addMonths(from, count, anchorDay) < ends) count += 1;
  return count;
}

/** The columns of a payment with `months` at the offer's price. */
export const offerColumns = (months: number) =>
  months > 0 ? { offerMonths: months, offerPriceIqd: FIRST_OFFER.monthlyPriceIqd } : {};

/** What `months` at the offer's price take off the plan's. */
export const offerSaves = (months: number, monthlyPriceIqd: number) =>
  months * (monthlyPriceIqd - FIRST_OFFER.monthlyPriceIqd);

/** The offer as the owner reads it; null while its plan is not sold above its price. */
export async function firstOffer(client: DbClient) {
  const [row] = await client.$queryRaw<{ planName: string; thenIqd: number; taken: number }[]>`
    SELECT t.name AS "planName", t.monthly_price_iqd AS "thenIqd",
           (SELECT count(DISTINCT p.merchant_id)::int FROM ${PAID} AND p.offer_months > 0) AS taken
      FROM plans t WHERE t.code = ${FIRST_OFFER.planCode} AND t.is_active
       AND t.monthly_price_iqd > ${FIRST_OFFER.monthlyPriceIqd}`;
  if (!row) return null;
  const { seats, months, monthlyPriceIqd } = FIRST_OFFER;
  return { ...row, seats, seatsLeft: Math.max(0, seats - row.taken), months, monthlyPriceIqd };
}
type Offer = NonNullable<Awaited<ReturnType<typeof firstOffer>>>;

function viewOf(offer: Offer, standing: Standing, planCode: string | undefined, now: Date) {
  const { thenIqd, months, monthlyPriceIqd, seatsLeft } = offer;
  const said = { thenIqd, months, monthlyPriceIqd, seatsLeft };
  const ends = standing.heldFrom && priceEnds(standing.heldFrom);
  if (ends)
    return ends > now && planCode === FIRST_OFFER.planCode
      ? { state: "held" as const, until: ends.toISOString(), ...said }
      : null;
  if (seatsLeft === 0 || !inTime(standing, now)) return null;
  return { state: "open" as const, until: lastDay(standing)!.toISOString(), ...said };
}

/** What each merchant is told of the offer; one it is not for is left out. */
export async function offerViews(
  client: DbClient,
  merchants: Array<{ id: string; planCode?: string }>,
  now = new Date()
) {
  const views = new Map<string, FirstOfferView>();
  const offer = merchants.length > 0 ? await firstOffer(client) : null;
  if (!offer) return views;
  const standings = await standingsOf(
    client,
    merchants.map((merchant) => merchant.id)
  );
  for (const { id, planCode } of merchants) {
    const standing = standings.get(id);
    const view = standing && viewOf(offer, standing, planCode, now);
    if (view) views.set(id, view);
  }
  return views;
}

/** What a month of each subscription's next payment costs, by subscription. */
export async function nextMonthPrices(
  client: DbClient,
  terms: Iterable<SubscriptionTerms>,
  now = new Date()
) {
  const rows = Array.from(terms);
  const inPlan = rows.filter((row) => row.planCode === FIRST_OFFER.planCode);
  const offer = inPlan.length > 0 ? await firstOffer(client) : null;
  const standings = offer
    ? await standingsOf(
        client,
        inPlan.map((row) => row.merchantId)
      )
    : new Map<string, Standing>();
  const priceOf = ({ merchantId, planCode, renewal, renewalFrom }: SubscriptionTerms) => {
    const standing = planCode === FIRST_OFFER.planCode && standings.get(merchantId);
    if (!offer || !standing || renewal.monthlyPriceIqd <= offer.monthlyPriceIqd)
      return renewal.monthlyPriceIqd;
    const his = standing.heldFrom
      ? (renewalFrom ?? now) < priceEnds(standing.heldFrom)
      : offer.seatsLeft > 0 && inTime(standing, now);
    return his ? offer.monthlyPriceIqd : renewal.monthlyPriceIqd;
  };
  return new Map(rows.map((row) => [row.subscriptionId, priceOf(row)]));
}
