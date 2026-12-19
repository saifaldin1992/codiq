/**
 * ق-324 — OpenTelemetry traces, sent only where the owner points them.
 *
 * WHAT IS SENT. One span per HTTP request and one per background job pass, in the OTLP/HTTP JSON
 * wire format every OpenTelemetry backend accepts (Grafana Cloud, Honeycomb, an otel collector…).
 * The span id IS the correlation id the logs already carry (`x-request-id`, 16 hex — the size of
 * an OTLP span id), so a slow span and its log lines are one search away from each other.
 *
 * WHY NOT THE SDK. `@sentry/node` already registers an OpenTelemetry provider in this process;
 * a second SDK fights it for the global tracer and for the module hooks its auto-instrumentation
 * needs. A request span and a job span answer the question the owner asked — where is the time
 * going — and need no hook, no global and no dependency.
 *
 * THE RULES (the same three as sentry.ts):
 *  1. INERT UNLESS CONFIGURED. No `CODIQ_OTEL_ENDPOINT`: nothing is recorded, nothing is sent.
 *  2. NOTHING ABOUT A CUSTOMER LEAVES. A span carries the route PATTERN (never the URL, its ids or
 *     its query), the method, the status, the duration and the request id. No IP, no user agent,
 *     no body, no actor.
 *  3. BOUNDED. At most MAX_QUEUE spans wait; beyond that they are dropped and counted, never
 *     buffered without end. A send has a timeout; a collector that is down costs a warning a
 *     minute, not the request path — recording is a push onto an array.
 *
 * SAMPLING. `CODIQ_OTEL_SAMPLE_RATIO` (0–1, default 1) keeps that share of healthy requests;
 * a 5xx and every job pass are always kept, because those are the ones somebody will look for.
 */
import { randomBytes } from "node:crypto";
import { logger } from "../logging/logger.js";

const MAX_QUEUE = 2048;
const BATCH = 256;
const FLUSH_EVERY_MS = 5_000;
const SEND_TIMEOUT_MS = 5_000;
const WARN_EVERY_MS = 60_000;
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** OTLP span kinds. */
export const SPAN_KIND = { internal: 1, server: 2 } as const;

type Attribute = string | number | boolean;
export interface FinishedSpan {
  name: string;
  kind: (typeof SPAN_KIND)[keyof typeof SPAN_KIND];
  spanId: string;
  startMs: number;
  endMs: number;
  failed: boolean;
  attributes: Record<string, Attribute>;
  /** A valid inbound `traceparent`: linked, never adopted (correlation.ts says why). */
  upstream?: string;
}

interface Settings {
  url: string;
  headers: Record<string, string>;
  service: string;
  release: string | undefined;
  ratio: number;
}

let settings: Settings | null = null;
let queue: FinishedSpan[] = [];
let dropped = 0;
let lastWarnAt = 0;
let timer: NodeJS.Timeout | null = null;

export function tracingEnabled(): boolean {
  return settings !== null;
}

/** `key=value,key2=value2` — the shape OTEL_EXPORTER_OTLP_HEADERS uses. */
function parseHeaders(raw: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const pair of (raw ?? "").split(",")) {
    const at = pair.indexOf("=");
    if (at <= 0) continue;
    const name = pair.slice(0, at).trim();
    const value = decodeURIComponent(pair.slice(at + 1).trim());
    if (/^[A-Za-z0-9-]+$/.test(name) && value) headers[name] = value;
  }
  return headers;
}

/** HTTPS only — the headers carry the backend's key. Plain http is let through to loopback. */
export function tracesUrl(endpoint: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return null;
  }
  const plainAllowed = parsed.protocol === "http:" && LOOPBACK.has(parsed.hostname);
  if (parsed.protocol !== "https:" && !plainAllowed) return null;
  const base = parsed.href.replace(/\/+$/, "");
  return base.endsWith("/v1/traces") ? base : `${base}/v1/traces`;
}

function ratioFrom(raw: string | undefined): number {
  const value = Number(raw ?? "1");
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
}

export function initTracing(environment: NodeJS.ProcessEnv = process.env, service = "codiq-api") {
  const endpoint = environment.CODIQ_OTEL_ENDPOINT?.trim();
  if (!endpoint) return false;
  const url = tracesUrl(endpoint);
  if (!url) {
    logger.warn("tracing.endpoint_refused", { reason: "https only (http to loopback in tests)" });
    return false;
  }
  settings = {
    url,
    headers: parseHeaders(environment.CODIQ_OTEL_HEADERS),
    service,
    release: environment.CODIQ_RELEASE?.trim() || undefined,
    ratio: ratioFrom(environment.CODIQ_OTEL_SAMPLE_RATIO),
  };
  return true;
}

/** Tests: back to the inert state. */
export function stopTracing() {
  if (timer) clearTimeout(timer);
  timer = null;
  settings = null;
  queue = [];
  dropped = 0;
}

export function recordSpan(span: FinishedSpan) {
  if (!settings) return;
  const sampled = span.failed || span.kind !== SPAN_KIND.server || Math.random() < settings.ratio;
  if (!sampled) return;
  if (queue.length >= MAX_QUEUE) {
    dropped += 1;
    return;
  }
  queue.push(span);
  if (queue.length >= BATCH) void flushTracing();
  else armFlush();
}

/** One-shot, armed by the first span after a send: an idle server holds no timer at all. */
function armFlush() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flushTracing();
  }, FLUSH_EVERY_MS);
  timer.unref();
}

/** Milliseconds as OTLP's nanosecond string — exact, with no float in between. */
const toNanos = (ms: number) => `${Math.round(ms)}000000`;

function attributeValue(value: Attribute) {
  if (typeof value === "number") {
    return Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value };
  }
  return typeof value === "boolean" ? { boolValue: value } : { stringValue: value };
}

const attributesOf = (record: Record<string, Attribute>) =>
  Object.entries(record).map(([key, value]) => ({ key, value: attributeValue(value) }));

function otlpSpan(span: FinishedSpan) {
  const link = span.upstream ? TRACEPARENT.exec(span.upstream) : null;
  return {
    traceId: randomBytes(16).toString("hex"),
    spanId: span.spanId,
    name: span.name,
    kind: span.kind,
    startTimeUnixNano: toNanos(span.startMs),
    endTimeUnixNano: toNanos(span.endMs),
    attributes: attributesOf(span.attributes),
    status: { code: span.failed ? 2 : 0 },
    ...(link ? { links: [{ traceId: link[1], spanId: link[2] }] } : {}),
  };
}

function payload(current: Settings, spans: FinishedSpan[]) {
  const resource: Record<string, Attribute> = { "service.name": current.service };
  if (current.release) resource["service.version"] = current.release;
  return {
    resourceSpans: [
      {
        resource: { attributes: attributesOf(resource) },
        scopeSpans: [{ scope: { name: "codiq" }, spans: spans.map(otlpSpan) }],
      },
    ],
  };
}

function warnOnce(event: string, context: Record<string, unknown>) {
  if (Date.now() - lastWarnAt < WARN_EVERY_MS) return;
  lastWarnAt = Date.now();
  logger.warn(event, context);
}

/** Sends what waits. Never throws: a collector that is down is a warning, not an outage. */
export async function flushTracing(): Promise<void> {
  const current = settings;
  if (!current || queue.length === 0) return;
  const spans = queue.splice(0, queue.length);
  const lost = dropped;
  dropped = 0;
  if (lost) warnOnce("tracing.dropped", { spans: lost });
  try {
    const answer = await fetch(current.url, {
      method: "POST",
      headers: { "content-type": "application/json", ...current.headers },
      body: JSON.stringify(payload(current, spans)),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!answer.ok) {
      warnOnce("tracing.send_refused", { status: answer.status, spans: spans.length });
    }
  } catch (error) {
    warnOnce("tracing.send_failed", { spans: spans.length, err: error });
  }
}
