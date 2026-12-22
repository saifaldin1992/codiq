/**
 * ق-348, ق-411 — WHAT HAPPENS TO A PLAN HERE HAPPENS AT THE LENDER.
 *
 * A plan that is cancelled, replaced or lapses here is cancelled at the lender; a plan whose order
 * came back is adjusted there. Our row changes first — the shopper must not be able to use the plan
 * whatever happens next — and in the SAME write it owes the lender a word (`lender_cancel_due_at`).
 * Then the lender is told. A lender that cannot answer, a process that stops between the two, a
 * lender not configured today: the word stays owed, and `lenderSweep` — on the worker's tick — says
 * it again with a growing gap, until the lender confirms. There is no last try; from the twentieth
 * on, each one is logged as an error so a person looks at it.
 *
 * A return waits as «adjusting» (بانتظار التعديل) and becomes «adjusted» when the lender confirms.
 * An answer can be lost after the lender did the work, so an adapter is told the same thing twice.
 */
import type { MarketPayment, Prisma } from "@prisma/client";
import { dbForMarket } from "../../../db/tenant-router.js";
import { logger } from "../../../logging/logger.js";
import { lender } from "../providers.js";
import { event } from "./events.js";

/** Thirty minutes doubling to a day. */
const FIRST_GAP_MS = 30 * 60 * 1000;
const LONGEST_GAP_MS = 24 * 60 * 60 * 1000;
const ERROR_FROM_ATTEMPT = 20;
/** How long one try holds a row, so a second worker skips it and a stopped one leaves it due. */
const LEASE_MS = 10 * 60 * 1000;
const BATCH = 50;
/**
 * Instalment plans exist only in the market, and every market store lives in the shared cell
 * (ق-255), so the market's client is the right one — for one plan and for the cross-store sweep.
 */
const db = () => dbForMarket();

const PLAN = {
  id: true,
  provider: true,
  providerRef: true,
  status: true,
  amountIqd: true,
  orderId: true,
  lenderCancelAttempts: true,
} satisfies Prisma.MarketPaymentSelect;
type Plan = Pick<MarketPayment, keyof typeof PLAN>;

function nextGap(attempts: number) {
  return Math.min(FIRST_GAP_MS * 2 ** Math.max(0, attempts - 1), LONGEST_GAP_MS);
}

/** Owed from `at`: goes into the write that lets the plan go. */
export const owedToLender = (at: Date) => ({ lenderCancelDueAt: at, lenderCancelAttempts: 0 });

async function sayToLender(plan: Plan) {
  if (!plan.providerRef) return;
  const provider = lender(plan.provider);
  if (!provider) throw new Error(`lender ${plan.provider} is not configured`);
  if (plan.status === "adjusting")
    await provider.adjustPlan({ planRef: plan.providerRef, amountIqd: 0 });
  else await provider.cancelPlan({ planRef: plan.providerRef });
}

/** The lender confirmed: nothing is owed, and a return is now complete. */
async function confirmed(plan: Plan, attempts: number) {
  const told = { lenderCancelAttempts: attempts, lenderCancelDueAt: null };
  if (plan.status !== "adjusting") {
    await db().marketPayment.update({ where: { id: plan.id }, data: told });
    await event(plan.id, "lender_cancelled", { detail: { attempts } });
    return;
  }
  // The order first: cut off between the two, the word is still owed and said again.
  if (plan.orderId)
    await db().storeOrder.update({
      where: { id: plan.orderId },
      data: { paymentStatus: "refunded" },
    });
  await db().marketPayment.update({
    where: { id: plan.id },
    data: { ...told, status: "adjusted", refundedIqd: plan.amountIqd },
  });
  await event(plan.id, "plan_adjusted", { amountIqd: 0, detail: { attempts } });
}

/** One try; true when the lender confirmed. Never throws for the lender's sake. */
async function tryLender(plan: Plan): Promise<boolean> {
  const attempts = plan.lenderCancelAttempts + 1;
  try {
    await sayToLender(plan);
  } catch (error) {
    await db().marketPayment.update({
      where: { id: plan.id },
      data: {
        lenderCancelAttempts: attempts,
        lenderCancelDueAt: new Date(Date.now() + nextGap(attempts)),
      },
    });
    const kind = plan.status === "adjusting" ? "lender_adjust_failed" : "lender_cancel_failed";
    await event(plan.id, kind, { detail: { attempts } });
    const log = attempts >= ERROR_FROM_ATTEMPT ? logger.error : logger.warn;
    log("payments.lender_unreachable", {
      paymentId: plan.id,
      lender: plan.provider,
      status: plan.status,
      attempts,
      err: error,
    });
    return false;
  }
  await confirmed(plan, attempts);
  return true;
}

const EVENT_OF = {
  cancelled: "plan_cancelled",
  expired: "plan_expired",
  adjusting: "adjust_requested",
} as const;

/**
 * Moves a plan out of `from` and tells the lender. False when the plan was not in `from` any more:
 * another caller moved it, and told the lender itself.
 */
export async function letPlanGo(
  planId: string,
  from: "code_sent" | "approved",
  to: keyof typeof EVENT_OF,
  kind: string = EVENT_OF[to]
): Promise<boolean> {
  const moved = await db().marketPayment.updateMany({
    where: { id: planId, status: from },
    data: {
      status: to,
      // «approved» and «adjusting» carry the day the plan was approved; the others have none.
      ...(to === "adjusting" ? {} : { paidAt: null }),
      ...owedToLender(new Date(Date.now() + LEASE_MS)),
    },
  });
  if (moved.count !== 1) return false;
  await event(planId, kind);
  await tryLender(
    await db().marketPayment.findUniqueOrThrow({ where: { id: planId }, select: PLAN })
  );
  return true;
}

/** The worker's pass over plans the lender has not confirmed yet. */
export async function lenderSweep(now = new Date()) {
  const due = await db().marketPayment.findMany({
    where: { lenderCancelDueAt: { lte: now } },
    select: { ...PLAN, lenderCancelDueAt: true },
    orderBy: { lenderCancelDueAt: "asc" },
    take: BATCH,
  });
  let told = 0;
  for (const { lenderCancelDueAt, ...plan } of due) {
    const claimed = await db().marketPayment.updateMany({
      where: { id: plan.id, lenderCancelDueAt },
      data: { lenderCancelDueAt: new Date(now.valueOf() + LEASE_MS) },
    });
    if (claimed.count === 1 && (await tryLender(plan))) told += 1;
  }
  return { due: due.length, told };
}
