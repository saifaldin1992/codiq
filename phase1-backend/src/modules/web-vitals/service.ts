/**
 * ق-327 — speed measured on real visitors' devices, in our own database. No consent banner is
 * needed only because a row cannot name anyone: the metric, the value, the kind of page and the
 * class of device. The owner reads the 75th percentile — the number Google's Core Web Vitals
 * judge by — against the same «good / needs improvement / poor» lines Google draws.
 */
import { prisma } from "../../db/prisma.js";
import { logger } from "../../logging/logger.js";
import { reportPageCrash } from "../../observability/sentry.js";
import { originalPlace } from "./original-place.js";
import type { ClientCrash, VitalMetric, VitalsBatch } from "./schema.js";

/** One address may send this many batches in the window; a page sends one or two. */
export const VITALS_BUDGET = { limit: 30, windowMs: 10 * 60_000 } as const;

/** Google's thresholds: at or under `good` is good, over `poor` is poor (ms; CLS unitless). */
const THRESHOLDS: Record<VitalMetric, { good: number; poor: number }> = {
  LCP: { good: 2500, poor: 4000 },
  INP: { good: 200, poor: 500 },
  CLS: { good: 0.1, poor: 0.25 },
  FCP: { good: 1800, poor: 3000 },
  TTFB: { good: 800, poor: 1800 },
};

function rate(metric: VitalMetric, p75: number) {
  const line = THRESHOLDS[metric];
  if (p75 <= line.good) return "good";
  return p75 > line.poor ? "poor" : "needs-improvement";
}

/** A crashing page reports once; a loop of them from one address stops here. */
export const CRASH_BUDGET = { limit: 10, windowMs: 10 * 60_000 } as const;

/** ق-355, ق-577: into the server's log, and reported where its own faults are. No table. */
export async function recordClientCrash({ at, ...crash }: ClientCrash) {
  const place = at && (await originalPlace(at));
  logger.warn("client.crash", { ...crash, ...(place ? { at: place } : {}) });
  reportPageCrash({ ...crash, ...(place ? { at: place } : {}) });
}

export async function recordVitals(batch: VitalsBatch) {
  await prisma.webVitalSample.createMany({
    data: batch.metrics.map((metric) => ({
      metric: metric.name,
      value: metric.value,
      surface: batch.surface,
      device: batch.device,
    })),
  });
}

type SummaryRow = {
  surface: string;
  device: string;
  metric: VitalMetric;
  samples: bigint;
  p75: number;
};

export async function vitalsSummary(days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await prisma.$queryRaw<SummaryRow[]>`
    SELECT surface, device, metric, COUNT(*) AS samples,
           percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75
    FROM web_vital_samples
    WHERE recorded_at >= ${since}
    GROUP BY surface, device, metric
    ORDER BY surface, device, metric`;
  return {
    days,
    thresholds: THRESHOLDS,
    rows: rows.map((row) => ({
      surface: row.surface,
      device: row.device,
      metric: row.metric,
      samples: Number(row.samples),
      p75: row.metric === "CLS" ? Math.round(row.p75 * 1000) / 1000 : Math.round(row.p75),
      rating: rate(row.metric, row.p75),
    })),
  };
}
