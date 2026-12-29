/**
 * codiq phase 15 — the worker process (ADR-004), beside the HTTP server and never in a request.
 *
 * ق-574 — it holds no clock. The scheduled jobs run when Cloudflare's calls: the server hears the
 * call and passes it here (jobs/tick.ts). The outbox drains when whoever wrote a message says so,
 * when a message it knows of comes due, and at every call of the clock. Between them the process
 * asks the database nothing, so the database sleeps.
 */
import { prisma } from "../db/prisma.js";
import { jobClaims } from "../jobs/claims.js";
import { healthWatch, JOBS } from "../jobs/list.js";
import { isOutboxSignalMessage, setOutboxSignalSink } from "../jobs/outbox-signal.js";
import { createJobRunner, runNow } from "../jobs/scheduler.js";
import { tickIn } from "../jobs/tick.js";
import { logger } from "../logging/logger.js";
import { erasureJob } from "../modules/customer-erasure/job.js";
import { pulse } from "../observability/job-pulse.js";
import { flushSentry, initSentry } from "../observability/sentry.js";
import { flushTracing, initTracing } from "../observability/tracing.js";
import { resolveNotificationProvider } from "./notification-provider.js";
import { startOutboxWorker } from "./outbox-worker.js";

// ق-577: this process has faults of its own, and the server's reporter does not hear them.
initSentry();
const provider = resolveNotificationProvider();
// ق-324: before the first pass, so it is traced too. Inert without an endpoint.
initTracing(process.env, "codiq-worker");

const jobs = [...JOBS, healthWatch(provider)];
const runner = createJobRunner(jobs, jobClaims(), pulse);
logger.info("worker.started", { job: "scheduler", jobs: jobs.map((job) => job.name) });

// ق-420: a restore ends with a start, and the copy brought its own turns back with it. So this one
// also runs whatever the turns say: an account that was deleted is deleted again at once.
void runNow({ name: "erasure", run: erasureJob });

const worker = startOutboxWorker(provider);
logger.info("worker.started", { job: "outbox", provider: provider?.name ?? null });

// A message is written by the API (it says so over the channel) or by a job here (it says so
// directly): both wake the one loop.
setOutboxSignalSink(() => worker.wake());
process.on("message", (message) => {
  if (isOutboxSignalMessage(message)) worker.wake();
  const at = tickIn(message);
  if (!at) return;
  void runner.tick(at);
  // Whatever a lost word or a sleeping server left behind goes out with the call.
  worker.look();
});

async function shutdown(signal: string) {
  logger.info("worker.stopping", { signal });
  setOutboxSignalSink(null);
  worker.stop();
  await Promise.all([flushTracing(), flushSentry()]);
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
