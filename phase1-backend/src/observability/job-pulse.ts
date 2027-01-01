/**
 * ق-577 — the scheduled jobs say outside that they ran. When two turns of the clock pass in silence
 * the owner is mailed by Sentry: a clock that stopped cannot say so, and neither can its server.
 *
 * The main copy alone: the free plan watches one clock.
 */
import * as Sentry from "@sentry/node";
import { tickMs } from "../jobs/cadence.js";
import { sentryEnabled } from "./sentry.js";

const MINUTE_MS = 60_000;

export function pulse(environment: NodeJS.ProcessEnv = process.env): void {
  if (!sentryEnabled() || environment.CODIQ_ENVIRONMENT?.trim() !== "production") return;
  const schedule = {
    type: "interval" as const,
    value: tickMs(environment) / MINUTE_MS,
    unit: "minute" as const,
  };
  Sentry.captureCheckIn(
    { monitorSlug: "codiq-jobs", status: "ok" },
    { schedule, checkinMargin: 15, failureIssueThreshold: 2, recoveryThreshold: 1 }
  );
}
