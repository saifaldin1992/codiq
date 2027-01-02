/** ق-574 — a job's turn is taken in one statement on its one row, so of two servers one runs it. */
import type { JobClaims } from "./scheduler.js";
import { prisma } from "../db/prisma.js";

/** A run that has not said it finished by then was cut off with its server. */
export const CUT_OFF_AFTER_MS = 20 * 60_000;

export function jobClaims(clock: () => Date = () => new Date()): JobClaims {
  return {
    async take(job, slot) {
      const now = clock();
      const cutOff = new Date(now.getTime() - CUT_OFF_AFTER_MS);
      const taken = await prisma.$executeRaw`
        INSERT INTO job_runs (job, slot, started_at) VALUES (${job}, ${slot}, ${now})
        ON CONFLICT (job) DO UPDATE
           SET slot = EXCLUDED.slot, started_at = EXCLUDED.started_at, finished_at = NULL
         WHERE job_runs.slot < EXCLUDED.slot
            OR (job_runs.slot = EXCLUDED.slot AND job_runs.finished_at IS NULL
                AND job_runs.started_at < ${cutOff})`;
      return taken === 1;
    },
    async finished(job, slot) {
      await prisma.jobRun.updateMany({ where: { job, slot }, data: { finishedAt: clock() } });
    },
  };
}
