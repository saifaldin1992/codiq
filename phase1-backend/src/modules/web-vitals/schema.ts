/** ق-327 — one batch of speed numbers from a visitor's page, and the owner's read of them. */
import { z } from "zod";

const VITAL_METRICS = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const;
const VITAL_SURFACES = ["market", "storefront", "merchant", "platform", "till", "landing"] as const;
export type VitalMetric = (typeof VITAL_METRICS)[number];

/** A page reports each metric once; five is every metric there is. */
const MAX_PER_BATCH = VITAL_METRICS.length;
/** Two minutes: past it the number is a tab left in the background, not a page load. */
const MAX_MS = 120_000;
/** A layout shift score is unitless; real pages sit far under 1, so 10 is a broken report. */
const MAX_CLS = 10;

const metricSchema = z
  .object({ name: z.enum(VITAL_METRICS), value: z.number().finite().min(0).max(MAX_MS) })
  .refine((metric) => metric.name !== "CLS" || metric.value <= MAX_CLS, {
    message: "CLS خارج المدى.",
    path: ["value"],
  });

export const vitalsBatchSchema = z.object({
  surface: z.enum(VITAL_SURFACES),
  device: z.enum(["mobile", "desktop"]),
  metrics: z.array(metricSchema).min(1).max(MAX_PER_BATCH),
});
export type VitalsBatch = z.infer<typeof vitalsBatchSchema>;

/**
 * ق-355 — a page that crashed in a visitor's browser. Four facts and no more: the kind of page,
 * which boundary caught it, the error's TYPE («TypeError»), and which line of our own built file it
 * was at (ق-577), never the address the page was open on. Never its message, which can
 * carry a name, a phone or an order; `.strict()` refuses one if a future client sends it.
 */
export const clientCrashSchema = z
  .object({
    surface: z.enum(VITAL_SURFACES),
    boundary: z.enum(["page", "app"]),
    kind: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/),
    at: z
      .string()
      .regex(/^[\w.-]{1,80}\.js:\d{1,7}:\d{1,7}$/)
      .optional(),
  })
  .strict();
export type ClientCrash = z.infer<typeof clientCrashSchema>;

export const vitalsReadSchema = z
  .object({ days: z.coerce.number().int().min(1).max(90).default(7) })
  .passthrough();
