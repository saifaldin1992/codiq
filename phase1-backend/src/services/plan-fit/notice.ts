/**
 * ق-559 — the line over his dashboard: from the start of the week, what goes and the day it does;
 * after it, what is put away. Null while his plan has room for all he has.
 */
import { prisma } from "../../db/prisma.js";
import { TRIAL_GRACE_DAYS } from "../../../../shared/plans/trial.js";
import type { FitCounts } from "../../../../shared/plans/fit.js";
import { any, planFitView } from "./view.js";

const DAY_MS = 86_400_000;

interface PlanFitNotice {
  planName: string;
  goes: (FitCounts & { on: string }) | null;
  hidden: FitCounts | null;
}

export async function planFitNotice(
  merchantId: string,
  now: Date = new Date()
): Promise<PlanFitNotice | null> {
  const week = new Date(now.valueOf() + TRIAL_GRACE_DAYS * DAY_MS);
  const [near, hidden] = await Promise.all([
    prisma.merchantSubscription.count({
      where: {
        ...{ merchantId, status: "active" },
        OR: [{ fitsOn: { not: null } }, { endsAt: { lte: week } }],
      },
    }),
    prisma.store.count({ where: { merchantId, ...SOMETHING_HIDDEN } }),
  ]);
  if (!near && !hidden && !(await teamHidden(merchantId))) return null;
  const view = await planFitView(merchantId, now);
  if (!view) return null;
  const goes = near && view.day && any(view.goes) ? view.goes : null;
  const notice = {
    planName: view.planName,
    goes: goes && { ...goes, on: view.day!.toISOString() },
    hidden: any(view.hidden) ? view.hidden : null,
  };
  return notice.goes || notice.hidden ? notice : null;
}

const HIDDEN = { some: { planHiddenAt: { not: null }, deletedAt: null } } as const;
/** A store of his that is put away, or has something in it that is. */
const SOMETHING_HIDDEN = {
  OR: [
    { planHiddenAt: { not: null } },
    { products: HIDDEN },
    { categories: HIDDEN },
    { staffMemberships: HIDDEN },
  ],
};
const teamHidden = (merchantId: string) =>
  prisma.merchantMembership.count({
    where: { merchantId, deletedAt: null, planHiddenAt: { not: null } },
  });
