/**
 * ق-239, ق-574 — every scheduled job in one burst, called by the clock outside the server.
 *
 * Neon charges for the time a database is awake, not for queries, and it sleeps five minutes after
 * the last one: clustering work is worth more than reducing it, so the jobs run one after another
 * inside one call and share one waking.
 *
 * NOTHING HERE REPEATS BY ITSELF. Cloudflare's cron calls (deploy/cloudflare/src/clock.ts → the
 * server's `/jobs/tick` → this process), and `worker-timers.guard.mjs` keeps a repeating timer out
 * of the backend: a clock inside the server stops when the server sleeps, and there are as many of
 * them as there are servers.
 *
 * A JOB'S TURN is a piece of the calendar: an hourly job has one turn from the hour to the next, a
 * job with no period one at each call. The first call inside a turn runs it, and it is taken in the
 * database (claims.ts), so a second server or a call that came twice finds it taken. An hourly job
 * so runs at every hour, whatever the pass before it took.
 *
 * WHAT IS NOT SCHEDULED HERE: the outbox. An order's confirmation waits for no turn;
 * `outbox/loop.ts` is told by whoever wrote the message.
 */
import { runJobPass } from "../logging/context.js";
import { logger } from "../logging/logger.js";
import { reportJobFault } from "../services/platform-faults.js";

export interface ScheduledJob {
  /** The `job` field every log line from this work carries. */
  name: string;
  /** How long one turn is. 0: every call is a turn. */
  everyMs: number;
  run: () => Promise<unknown>;
}

/** Who took a job's turn, kept where every server sees it. */
export interface JobClaims {
  /** True for one caller alone; for that one again when its run was cut off. */
  take(job: string, slot: Date): Promise<boolean>;
  finished(job: string, slot: Date): Promise<void>;
}

const MINUTE_MS = 60_000;

/** The beginning of the turn `at` falls in. */
export const slotOf = (everyMs: number, at: Date) => {
  const length = everyMs > 0 ? everyMs : MINUTE_MS;
  return new Date(Math.floor(at.getTime() / length) * length);
};

/** Said in the log, reported outside, and counted among the faults the owner is mailed about. */
function jobFailed(name: string, error: unknown) {
  logger.error("job.failed", { job: name, err: error });
  reportJobFault(error, name);
}

/** Whether it finished. A failure is its own alone: the jobs after it still get their turns. */
export async function runNow({ name, run }: Pick<ScheduledJob, "name" | "run">): Promise<boolean> {
  try {
    await runJobPass(name, run);
    return true;
  } catch (error) {
    jobFailed(name, error);
    return false;
  }
}

/** One job in its turn. A run that failed is not finished: a later call in it runs it again. */
async function runInTurn(job: ScheduledJob, at: Date, claims: JobClaims) {
  const slot = slotOf(job.everyMs, at);
  if (!(await claims.take(job.name, slot))) return;
  if (await runNow(job)) await claims.finished(job.name, slot);
}

/** `ran` is told after every pass that could read the turns, whatever a job of it did. */
export function createJobRunner(
  jobs: readonly ScheduledJob[],
  claims: JobClaims,
  ran: () => void = () => undefined
) {
  let working: Promise<void> | null = null;
  let waiting: Date | null = null;

  async function pass(at: Date) {
    try {
      for (const job of jobs) await runInTurn(job, at, claims);
      ran();
    } catch (error) {
      // The turns could not be read: the database is away. Nothing was taken, so the next call
      // finds them all.
      jobFailed("scheduler", error);
    }
  }

  async function work(at: Date) {
    for (let next: Date | null = at; next;) {
      waiting = null;
      await pass(next);
      next = waiting;
    }
  }

  return {
    /** The clock called. A call that comes during a pass waits for its end: the latest alone. */
    tick(at: Date): Promise<void> {
      if (working) {
        waiting = at;
        return working;
      }
      working = work(at).finally(() => {
        working = null;
      });
      return working;
    },
  };
}
