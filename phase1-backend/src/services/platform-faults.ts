/**
 * ق-527 — the server's own faults, counted by the hour: a request that ended in a 500 nothing
 * foresaw, or a job that failed. The health watch reads them and mails the owner.
 *
 * Counted here and written every few seconds as one row, so a fault that hits every request does
 * not add a write to each of them. When the database is what failed there is nowhere to write: that
 * is the watch from outside (deploy/cloudflare/src/watch.ts). The fault's text stays in the log.
 */
import { prisma } from "../db/prisma.js";
import { reportServerFault } from "../observability/sentry.js";

const FLUSH_AFTER_MS = 5_000;
const HOUR_MS = 60 * 60 * 1000;

type Last = { place: string; requestId?: string };
let waiting: (Last & { count: number }) | null = null;
let timer: NodeJS.Timeout | null = null;

export function noteFault(place: string, requestId?: string): void {
  waiting = { place, requestId, count: (waiting?.count ?? 0) + 1 };
  if (timer) return;
  timer = setTimeout(() => void flushFaults().catch(() => undefined), FLUSH_AFTER_MS);
  timer.unref();
}

/** A request's fault: to the outside service when there is one, and counted for the owner. */
export function reportFault(error: unknown, at: Parameters<typeof reportServerFault>[1]): void {
  reportServerFault(error, at);
  noteFault(at.route ?? "unknown", at.requestId);
}

export async function flushFaults(now = new Date()): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const seen = waiting;
  waiting = null;
  if (!seen) return;
  const hour = new Date(Math.floor(now.valueOf() / HOUR_MS) * HOUR_MS);
  const last = { lastPlace: seen.place, lastRequestId: seen.requestId ?? null };
  await prisma.platformFaultHour.upsert({
    where: { hour },
    create: { hour, faults: seen.count, ...last },
    update: { faults: { increment: seen.count }, ...last },
  });
}

/** The faults of the hours from `since` on, and where the last of them was. */
export async function faultsSince(since: Date) {
  const hours = await prisma.platformFaultHour.findMany({
    where: { hour: { gte: since } },
    orderBy: { hour: "desc" },
  });
  return { count: hours.reduce((sum, row) => sum + row.faults, 0), last: hours[0] };
}
