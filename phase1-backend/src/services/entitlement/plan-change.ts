/**
 * ق-410 — moving a merchant to another plan.
 *
 * The days he paid for are his. They move to the new plan at their value, each at the price of the
 * terms it was paid under (ق-415): thirty days of a 40,000 plan are sixty of a 20,000 one. What a
 * date means does not change with the plan either: a late merchant who moves without paying keeps
 * the day he was due, and one who pays now is counted as any late payment is (`paymentBase`).
 *
 * The free plan has no days to give, so moving to it with paid days left needs the owner to say so.
 * Whoever changes the plan reads the outcome first (`previewPlanChange`) and confirms the
 * subscription he read it for: a second press, or a second window, finds another subscription and
 * is told.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { paymentDate } from "../finance/merchant-payments.js";
import type { AccountPaymentMethod } from "../finance/payment-methods.js";
import { UUID_PATTERN } from "../keyset-cursor.js";
import { addMonths } from "./add-months.js";
import { billingStateAt, setPaidThrough } from "./billing.js";
import { trialMonthEnds } from "../../../../shared/plans/trial.js";
import { monthsAtOffer, offerColumns, offerSaves } from "./first-offer.js";
import { featuresToStop, mailFeaturesStopping } from "./features-stopping.js";
import { daysAfterMove, settleAfterMove, trialWeekEnds } from "../plan-fit/move.js";
import { subscriptionTerms } from "./terms.js";

const DAY_MS = 86_400_000;

/** A payment inside the week of grace counts from the day it was due; after it, from its own. */
export function paymentBase(paidThrough: Date | null, paidAt: Date): Date {
  return paidThrough && billingStateAt(paidThrough, paidAt) !== "suspended" ? paidThrough : paidAt;
}

const CURRENT = {
  id: true,
  endsAt: true,
  paidThrough: true,
  billingAnchorDay: true,
  plan: { select: { code: true, name: true, monthlyPriceIqd: true } },
  payments: {
    where: { correction: null, periodFrom: { not: null } },
    select: {
      periodFrom: true,
      months: true,
      offerMonths: true,
      offerPriceIqd: true,
      paidThroughAfter: true,
      planVersion: { select: { monthlyPriceIqd: true } },
    },
  },
} satisfies Prisma.MerchantSubscriptionSelect;

/** The subscription, and the price of the terms it runs on at `now`. */
export async function subscriptionAt(
  tx: Prisma.TransactionClient | typeof prisma,
  where: { merchantId: string; status: "active" } | { id: string },
  now?: Date
) {
  const row = await tx.merchantSubscription.findFirst({
    where,
    orderBy: { startedAt: "desc" },
    select: CURRENT,
  });
  if (!row) return null;
  const { current } = await subscriptionTerms(tx, row.id, now);
  // A plan that was free when he took it and is paid now has only its present price.
  return { ...row, priceNow: current.monthlyPriceIqd || row.plan.monthlyPriceIqd };
}
type Current = Awaited<ReturnType<typeof subscriptionAt>>;

type Paid = NonNullable<Current>["payments"][number];

/** A payment's days and the price of each: the months of an offer first, at theirs (ق-561). */
function pricedDays({ periodFrom, paidThroughAfter, planVersion, ...paid }: Paid) {
  if (!periodFrom || !planVersion) return [];
  const full = { from: periodFrom, to: paidThroughAfter, price: planVersion.monthlyPriceIqd };
  if (!paid.offerPriceIqd) return [full];
  const ends = paid.offerMonths === paid.months ? full.to : addMonths(periodFrom, paid.offerMonths);
  return [
    { ...full, to: ends, price: paid.offerPriceIqd },
    { ...full, from: ends },
  ];
}

/** Milliseconds times price, over the days from `now` to the day he is paid to. */
function paidValue(current: NonNullable<Current>, now: Date) {
  const [start, end] = [now.valueOf(), current.paidThrough?.valueOf() ?? 0];
  let [rest, value] = [Math.max(0, end - start), 0];
  for (const { from, to, price } of current.payments.flatMap(pricedDays)) {
    const span = Math.max(0, Math.min(end, to.valueOf()) - Math.max(start, from.valueOf()));
    value += span * price;
    rest -= span;
  }
  return value + Math.max(0, rest) * current.priceNow;
}

interface NextPlan {
  monthlyPriceIqd: number;
}

/** What the change does to his dates, in one place for the preview, the write and a correction. */
export function planChangeOutcome(
  current: Current,
  next: NextPlan,
  /** The day the money of its first month came; null when it has not. */
  paidAt: Date | null,
  now: Date
) {
  const paidThrough = current?.paidThrough ?? null;
  const left = paidThrough ? Math.max(0, paidThrough.valueOf() - now.valueOf()) : 0;
  const remainingDays = Math.round(left / DAY_MS);
  if (next.monthlyPriceIqd <= 0)
    return { remainingDays, convertedDays: 0, lostDays: remainingDays, billing: null };

  const converted = current ? Math.floor(paidValue(current, now) / next.monthlyPriceIqd) : 0;
  // Paid ahead: his days at their new value. Late: the day he was due. Never billed: due already.
  const due =
    left > 0 ? new Date(now.valueOf() + converted) : (paidThrough ?? new Date(now.valueOf() - 1));
  const dueDay = (left > 0 ? null : current?.billingAnchorDay) ?? due.getUTCDate();
  const base = paidAt ? paymentBase(due, paidAt) : due;
  const anchorDay = base === due ? dueDay : base.getUTCDate();
  return {
    remainingDays,
    convertedDays: Math.round(converted / DAY_MS),
    lostDays: 0,
    billing: {
      due,
      dueDay,
      base,
      anchorDay,
      paidThrough: paidAt ? addMonths(base, 1, anchorDay) : due,
    },
  };
}

async function planFor(tx: Prisma.TransactionClient | typeof prisma, planCode: string) {
  const plan = await tx.plan.findUnique({
    where: { code: planCode },
    select: { id: true, code: true, name: true, isActive: true, monthlyPriceIqd: true },
  });
  if (!plan?.isActive) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الباقة المطلوبة غير متاحة.");
  return plan;
}

const monthLeft = (endsAt: Date | null, now: Date) => {
  const last = endsAt && trialMonthEnds(endsAt);
  return last && last > now ? last : null;
};

/** What the first month on `next` costs, its money come on `paidAt` (ق-561: the offer's price). */
async function firstMonth(
  client: Prisma.TransactionClient | typeof prisma,
  merchantId: string,
  next: { code: string; monthlyPriceIqd: number },
  billing: ReturnType<typeof planChangeOutcome>["billing"],
  paidAt: Date | null
) {
  if (!billing || !paidAt) return null;
  const { code: planCode, monthlyPriceIqd } = next;
  const { base: from, anchorDay } = billing;
  const bought = { planCode, monthlyPriceIqd, months: 1, from, anchorDay, paidAt };
  const offered = await monthsAtOffer(client, merchantId, bought);
  const amountIqd = monthlyPriceIqd - offerSaves(offered, monthlyPriceIqd);
  return { amountIqd, months: 1, paidAt, ...offerColumns(offered) };
}

/** Read only: what the owner confirms. `subscriptionId` goes back with the confirmation. */
export async function previewPlanChange(
  merchantId: string,
  input: { planCode: string; paymentReceived: boolean; paidAt?: string }
) {
  const merchant = UUID_PATTERN.test(merchantId)
    ? await prisma.merchant.findUnique({ where: { id: merchantId }, select: { id: true } })
    : null;
  if (!merchant) throw new HttpError(404, "RESOURCE_NOT_FOUND", "التاجر غير موجود.");
  const plan = await planFor(prisma, input.planCode);
  const current = await subscriptionAt(prisma, { merchantId, status: "active" });
  const now = new Date();
  const paidAt = input.paymentReceived ? paymentDate(input.paidAt, now) : null;
  const { billing, ...days } = planChangeOutcome(current, plan, paidAt, now);
  const paid = await firstMonth(prisma, merchantId, plan, billing, paidAt);
  return {
    subscriptionId: current?.id ?? null,
    from: current
      ? { code: current.plan.code, name: current.plan.name, paidThrough: current.paidThrough }
      : null,
    to: { code: plan.code, name: plan.name, monthlyPriceIqd: plan.monthlyPriceIqd },
    ...days,
    /** A free month still running ends with the move. */
    trialEndsAt: monthLeft(current?.endsAt ?? null, now),
    paidThrough: billing?.paidThrough ?? null,
    state: billingStateAt(billing?.paidThrough ?? null, now),
    amountIqd: paid?.amountIqd ?? 0,
  };
}

export interface PlanChange {
  /** The subscription the outcome was read for; left out by the system's own changes. */
  expectedSubscriptionId?: string | null;
  /** The owner's word that the paid days end with the move to the free plan. */
  acceptLostDays?: boolean;
  paymentReceived: boolean;
  /** How the money of that first month came, and the day it did; now when none is given. */
  paymentMethod?: AccountPaymentMethod;
  paidAt?: string;
  recordedByLabel: string;
}

/** The change was confirmed for the subscription he is on, and not for an earlier one. */
function assertStillOn(currentId: string | null, change: PlanChange) {
  if (change.expectedSubscriptionId !== undefined && change.expectedSubscriptionId !== currentId)
    throw new HttpError(
      409,
      "SUBSCRIPTION_CHANGED",
      "تغيّر اشتراك هذا التاجر قبل التأكيد. حدّث الصفحة وراجع النتيجة ثم أكّد."
    );
}

/**
 * The single write path for a merchant's active subscription; runs inside the caller's
 * transaction.
 */
export async function replaceActiveSubscription(
  tx: Prisma.TransactionClient,
  merchantId: string,
  planId: string,
  change: PlanChange
) {
  await tx.$queryRaw`
    SELECT id FROM merchant_subscriptions
     WHERE merchant_id = ${merchantId}::uuid AND status = 'active' FOR UPDATE`;
  const current = await subscriptionAt(tx, { merchantId, status: "active" });
  assertStillOn(current?.id ?? null, change);
  const now = new Date();
  const next = await tx.plan.findUniqueOrThrow({
    where: { id: planId },
    select: { id: true, code: true, monthlyPriceIqd: true, name: true },
  });
  const paidAt = change.paymentReceived ? paymentDate(change.paidAt, now) : null;
  const outcome = planChangeOutcome(current, next, paidAt, now);
  if (outcome.lostDays > 0 && !change.acceptLostDays)
    throw new HttpError(
      409,
      "PAID_DAYS_LEFT",
      `للتاجر ${outcome.lostDays} يوماً مدفوعاً، والباقة المجانية لا تحملها. أكّد ذلك أولاً.`
    );
  // ق-559: a free month's own week is the whole of his seven days.
  const lastDay = trialWeekEnds(current?.endsAt ?? null, now);
  const stopping = await featuresToStop(tx, current, planId, now, lastDay ?? undefined);
  const days = await daysAfterMove(tx, current, next, now);
  const { countsFrom, fitsOn } = days;
  const paid = await firstMonth(tx, merchantId, next, outcome.billing, paidAt);
  await tx.merchantSubscription.updateMany({
    where: { merchantId, status: "active" },
    data: { status: "cancelled", endsAt: now },
  });
  const created = await tx.merchantSubscription.create({
    data: {
      merchantId,
      planId,
      ...{ status: "active", countsFrom, fitsOn },
      ...(Object.keys(stopping.days).length ? { featuresStopping: stopping.days } : {}),
    },
    select: { id: true, merchantId: true, billingState: true, planVersionId: true },
  });
  await mailFeaturesStopping(tx, merchantId, next.name, stopping);
  await settleAfterMove(tx, merchantId, next, days, now);
  if (!outcome.billing) return created;
  const { due, dueDay, base, anchorDay, paidThrough } = outcome.billing;
  await setPaidThrough(tx, created, { paidThrough, anchorDay, now });
  if (paid)
    await tx.subscriptionPayment.create({
      data: {
        subscriptionId: created.id,
        merchantId,
        ...paid,
        method: change.paymentMethod ?? "other",
        paidThroughBefore: due,
        paidThroughAfter: paidThrough,
        anchorDayBefore: dueDay,
        planVersionId: created.planVersionId,
        periodFrom: base,
        recordedByLabel: change.recordedByLabel,
      },
    });
  return created;
}
