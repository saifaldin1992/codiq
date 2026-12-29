/**
 * Outbox worker — loop. Split verbatim from outbox-worker.ts
 * (review batch 5, ت-١); outbox-worker.ts re-exports what it always exported.
 */
import type { NotificationProvider } from "../notification-provider.js";
import { runJobPass } from "../../logging/context.js";
import { logger } from "../../logging/logger.js";
import { reportJobFault } from "../../services/platform-faults.js";
import { nextDueAt, type OutboxBatchResult, processOutboxBatch } from "./batch.js";

/**
 * Continuous loop for the standalone worker process; guarded against overlap.
 *
 * D-41 (phase 24-أ): every PASS runs inside its own correlation id, so a
 * notification that failed to send is traceable to the run that tried — which
 * is the only way «this message never arrived» becomes a line to read rather
 * than a guess about which of the last few hundred passes it was in.
 */
interface OutboxWorkerOptions {
  /** While there is work to drain. */
  fastMs?: number;
  /** The longest wait after passes that failed. */
  failedMaxMs?: number;
  /** How long one signal keeps the loop in fast mode. */
  fastWindowMs?: number;
  /**
   * The pass itself. Production never passes it — the default is exactly what
   * this worker has always done. It exists so the BACKOFF can be tested without
   * a database: the loop's decisions are pure arithmetic over a batch result,
   * and making them reachable only through Postgres would mean the one thing
   * worth pinning here is the one thing nothing pins.
   */
  runPass?: () => Promise<OutboxBatchResult>;
  /** When the next waiting message is due; null when none waits. Replaced by the same tests. */
  nextDue?: () => Promise<Date | null>;
}

interface OutboxWorker {
  stop: () => void;
  /**
   * «There is work.» Resets to fast and holds it for `fastWindowMs`. Idempotent and free to call
   * often.
   */
  wake: () => void;
  /** ق-574: one pass now, for whatever is due. Nobody said that there is anything. */
  look: () => void;
}

const OUTBOX_FAST_MS = 1_000;

const OUTBOX_FAST_WINDOW_MS = 60_000;

/** A message due later than this is found by a call of the clock before it. */
const FARTHEST_MS = 24 * 60 * 60 * 1000;

/**
 * ق-239, ق-574 — IT ASKS WHILE THERE IS WORK, AND OTHERWISE NOT AT ALL.
 *
 * Every question keeps the database awake for five more minutes, so none is asked on a guess:
 *
 *   DRAIN FAST. A pass that did anything is followed by the next in a second.
 *
 *   WAKE ON A SIGNAL. `wake()` is called by the process that just WROTE a message, whose own
 *   transaction has the database awake. It holds the loop fast for a minute, because the signal
 *   comes from inside that transaction and the row may not be there yet.
 *
 *   THEN WAIT FOR WHAT IS KNOWN. A pass that found nothing asks once when the next message is due
 *   — a retry, or one kept for its hour — and sets one timer for it. With none, no timer.
 *
 * Under all of it is the clock outside (`look()`, at every call): a signal that was lost, or a
 * timer that ended with its server, costs one turn of the clock and no message.
 *
 * `LISTEN/NOTIFY` is not used: Neon drops the listening session when it sleeps, and holding one
 * open would keep it awake.
 */
export function startOutboxWorker(
  provider: NotificationProvider | null,
  options: OutboxWorkerOptions = {}
): OutboxWorker {
  const fastMs = options.fastMs ?? OUTBOX_FAST_MS;
  const failedMaxMs = Math.max(fastMs, options.failedMaxMs ?? 30 * 60 * 1000);
  const fastWindowMs = options.fastWindowMs ?? OUTBOX_FAST_WINDOW_MS;
  const runPass = options.runPass ?? (() => processOutboxBatch(provider));
  const nextDue = options.nextDue ?? nextDueAt;

  let running = false;
  let again = false;
  let stopped = false;
  let failedMs = fastMs;
  let fastUntil = 0;
  let timer: NodeJS.Timeout | null = null;

  const schedule = (ms: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    // `unref` so a worker with nothing to do never holds the process open on its
    // own — shutdown is decided by SIGTERM, not by a pending timer.
    timer = setTimeout(() => {
      void pass();
    }, ms);
    timer.unref?.();
  };

  /** How long until the next pass; null when nothing is known to be due. */
  async function restAfter(result: OutboxBatchResult): Promise<number | null> {
    // `claimed`, not `sent`: a pass that claimed rows and skipped every one of them (no provider,
    // no recipient) still DID work, and the next row may be sendable.
    if (result.claimed > 0 || again || Date.now() < fastUntil) return fastMs;
    const due = await nextDue();
    return due && Math.min(Math.max(due.getTime() - Date.now(), fastMs), FARTHEST_MS);
  }

  async function pass(): Promise<void> {
    if (stopped || running) return;
    running = true;
    again = false;
    let rest: number | null;
    try {
      const result = await runJobPass("outbox", runPass);
      if (result.sent > 0 || result.deadLettered > 0 || result.retried > 0) {
        logger.info("job.pass", { job: "outbox", ...result });
      }
      rest = await restAfter(result);
      failedMs = fastMs;
    } catch (error) {
      logger.error("job.failed", { job: "outbox", err: error });
      reportJobFault(error, "outbox");
      // Hammering a database that just refused a query is how a transient fault becomes an outage.
      failedMs = Math.min(failedMs * 2, failedMaxMs);
      rest = failedMs;
    }
    running = false;
    if (rest !== null) schedule(rest);
  }

  const look = () => {
    if (stopped) return;
    again = running;
    if (!running) schedule(0);
  };

  schedule(fastMs);
  return {
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
    look,
    wake: () => {
      if (stopped) return;
      fastUntil = Date.now() + fastWindowMs;
      failedMs = fastMs;
      // Not «run now»: the signal fires from inside the enqueueing TRANSACTION,
      // so the row may not be committed yet. The fast window polls until it
      // appears, and costs nothing — that transaction has the database awake.
      if (!running) schedule(fastMs);
    },
  };
}
