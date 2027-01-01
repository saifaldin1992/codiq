/**
 * ق-574 — the clock's call, on its way from Cloudflare to the process that runs the jobs.
 *
 * The Worker's cron asks `POST /jobs/tick` and signs the time it calls for with a key drawn from
 * the platform's own (auth/keys.ts), which it hands the server anyway: nobody else can start the
 * jobs, and there is no other secret to set. The server passes the call to its worker process, and
 * answers whether it did.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const TICK_HEADER = "x-codiq-tick";

/** A call for a time long gone, or one still to come, is not the clock's. */
const HOUR_MS = 60 * 60_000;
const AHEAD_MS = 5 * 60_000;

/** The same text is signed in deploy/cloudflare/src/clock.ts. */
const signed = (at: string, key: Buffer) =>
  createHmac("sha256", key).update(`codiq.jobs.tick:${at}`).digest();

/** The time the clock calls for, or null when it was not the clock. */
export function readTick(header: string | undefined, key: Buffer, now = Date.now()): Date | null {
  const [, at, signature] = /^(\d{13})\.([0-9a-f]{64})$/.exec(header ?? "") ?? [];
  if (!at || !timingSafeEqual(Buffer.from(signature, "hex"), signed(at, key))) return null;
  const late = now - Number(at);
  return late > HOUR_MS || late < -AHEAD_MS ? null : new Date(Number(at));
}

type Pass = (at: Date) => void;
let toWorker: Pass | null = null;

/** Set by whoever holds the worker process; null while there is none. */
export function setTickSink(next: Pass | null) {
  toWorker = next;
}

export function passTick(at: Date): boolean {
  if (!toWorker) return false;
  toWorker(at);
  return true;
}

/** What crosses between the two processes. */
export const tickMessage = (at: Date) => ({ codiqTick: at.getTime() });

export function tickIn(message: unknown): Date | null {
  const at = (message as { codiqTick?: unknown } | null)?.codiqTick;
  return typeof at === "number" ? new Date(at) : null;
}
