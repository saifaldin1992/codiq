/**
 * ق-348 — A PLAN WE LET GO IS CANCELLED AT THE LENDER, EVEN IF THE LENDER IS DOWN.
 *
 * Before this, letting a plan go after its order failed swallowed the lender's
 * error: our row said «cancelled», the lender's still said «open», and nothing
 * ever came back for it — a shopper could be billed monthly for goods that were
 * never ordered. The code-locked path and the order-cancelled path had the
 * opposite defect: the error escaped AFTER our row was already changed (or
 * before it was), so one side or the other was left wrong.
 *
 * Now every cancellation goes through `cancelAtLender`: our row is cancelled
 * first (the shopper must not be able to use the plan again whatever happens
 * next), then the lender is asked. If it cannot answer, the row is marked as
 * OWING a cancellation, and `lenderCancelSweep` — on the worker's tick — asks
 * again with a growing gap, until the lender confirms or the attempts run out,
 * at which point it is logged as an error for a person to settle by hand.
 */
import { dbForMarket } from "../../../db/tenant-router.js";
import { logger } from "../../../logging/logger.js";
import { lender } from "../providers.js";
import { event } from "./events.js";

/** Thirty minutes doubling to a day: about two weeks of tries in all. */
const FIRST_GAP_MS = 30 * 60 * 1000;
const LONGEST_GAP_MS = 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 20;
/** How long a sweep holds a row it is working on, so a second worker skips it. */
const LEASE_MS = 10 * 60 * 1000;
const BATCH = 50;
/**
 * Instalment plans exist only in the market, and every market store lives in the shared cell
 * (ق-255), so the market's client is the right one — for one plan and for the cross-store sweep.
 */
const db = () => dbForMarket();

type Owed = { id: string; provider: string; providerRef: string | null };

function nextGap(attempts: number) {
  return Math.min(FIRST_GAP_MS * 2 ** Math.max(0, attempts - 1), LONGEST_GAP_MS);
}

/** One try. True when the lender confirmed (or there is nothing to cancel there). */
async function tryLender(payment: Owed, attempts: number): Promise<boolean> {
  const provider = lender(payment.provider);
  if (!payment.providerRef || !provider) return true;
  try {
    await provider.cancelPlan({ planRef: payment.providerRef });
  } catch (error) {
    const gaveUp = attempts >= MAX_ATTEMPTS;
    await db().marketPayment.update({
      where: { id: payment.id },
      data: {
        lenderCancelAttempts: attempts,
        lenderCancelDueAt: gaveUp ? null : new Date(Date.now() + nextGap(attempts)),
      },
    });
    await event(payment.id, gaveUp ? "lender_cancel_gave_up" : "lender_cancel_failed", {
      detail: { attempts },
    });
    (gaveUp ? logger.error : logger.warn)("payments.lender_cancel_failed", {
      paymentId: payment.id,
      lender: payment.provider,
      attempts,
      gaveUp,
      err: error,
    });
    return false;
  }
  await db().marketPayment.update({
    where: { id: payment.id },
    data: { lenderCancelAttempts: attempts, lenderCancelDueAt: null },
  });
  await event(payment.id, "lender_cancelled", { detail: { attempts } });
  return true;
}

/**
 * Ask the lender to cancel a plan whose row here is already cancelled. Never
 * throws for the lender's sake: a failure is recorded and retried by the sweep.
 */
export async function cancelAtLender(payment: Owed & { lenderCancelAttempts?: number }) {
  return tryLender(payment, (payment.lenderCancelAttempts ?? 0) + 1);
}

/** The worker's pass over plans the lender still owes us a cancellation for. */
export async function lenderCancelSweep(now = new Date()) {
  const due = await db().marketPayment.findMany({
    where: { lenderCancelDueAt: { lte: now } },
    select: {
      id: true,
      provider: true,
      providerRef: true,
      lenderCancelAttempts: true,
      lenderCancelDueAt: true,
    },
    orderBy: { lenderCancelDueAt: "asc" },
    take: BATCH,
  });
  let cancelled = 0;
  for (const row of due) {
    const claimed = await db().marketPayment.updateMany({
      where: { id: row.id, lenderCancelDueAt: row.lenderCancelDueAt },
      data: { lenderCancelDueAt: new Date(now.valueOf() + LEASE_MS) },
    });
    if (claimed.count !== 1) continue;
    if (await tryLender(row, row.lenderCancelAttempts + 1)) cancelled += 1;
  }
  return { due: due.length, cancelled };
}
