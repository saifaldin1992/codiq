/**
 * ق-527 — the server's own faults: a request that ended in a 500 nothing foresaw, or a job that
 * failed. Counted by the hour, which the health watch reads and mails the owner about; and (ق-529)
 * place by place with the stores they touched, which his monitoring page reads.
 *
 * Counted here and written every few seconds, so a fault that hits every request does not add a
 * write to each of them. When the database is what failed there is nowhere to write: that is the
 * watch from outside (deploy/cloudflare/src/watch.ts). The fault's text stays in the log.
 */
import { prisma } from "../db/prisma.js";
import { reportBackgroundFault, reportServerFault } from "../observability/sentry.js";
import { keepFaults, type WaitingFault } from "./platform-fault-log.js";

const FLUSH_AFTER_MS = 5_000;
const HOUR_MS = 60 * 60 * 1000;

/** By place. The places are the server's own routes and jobs, so there are only so many. */
let waiting = new Map<string, WaitingFault>();
let lastPlace = "";
let timer: NodeJS.Timeout | null = null;

/** So many between two writes; past them they are counted together. */
const MOST_PLACES = 50;

export function noteFault(at: string, requestId?: string, storeSlug?: string): void {
  const place = waiting.has(at) || waiting.size < MOST_PLACES ? at : "other";
  const seen = waiting.get(place) ?? { place, count: 0, stores: new Map<string, number>() };
  seen.count += 1;
  seen.requestId = requestId;
  if (storeSlug) seen.stores.set(storeSlug, (seen.stores.get(storeSlug) ?? 0) + 1);
  waiting.set(place, seen);
  lastPlace = place;
  if (timer) return;
  timer = setTimeout(() => void flushFaults().catch(() => undefined), FLUSH_AFTER_MS);
  timer.unref();
}

type FailedRequest = {
  requestId: string;
  method: string;
  route: string;
  status: number;
  params?: Record<string, string>;
};

/** A request's fault: to the outside service when there is one, and counted for the owner. */
export function reportFault(error: unknown, at: FailedRequest): void {
  reportServerFault(error, at);
  // Both addresses of the server are one place: «/api/v1/store/…» and «/api/store/…».
  noteFault(
    `${at.method} ${at.route.replace(/^\/api(\/v1)?(?=\/)/, "")}`,
    at.requestId,
    at.params?.storeSlug
  );
}

/** ق-577: a job's fault, in the same two places. */
export function reportJobFault(error: unknown, job: string): void {
  reportBackgroundFault(error, `job:${job}`);
  noteFault(`job:${job}`);
}

export async function flushFaults(now = new Date()): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const seen = Array.from(waiting.values());
  waiting = new Map();
  if (!seen.length) return;
  const hour = new Date(Math.floor(now.valueOf() / HOUR_MS) * HOUR_MS);
  const count = seen.reduce((sum, fault) => sum + fault.count, 0);
  const requestId = seen.find((fault) => fault.place === lastPlace)?.requestId ?? null;
  const last = { lastPlace, lastRequestId: requestId };
  await prisma.platformFaultHour.upsert({
    where: { hour },
    create: { hour, faults: count, ...last },
    update: { faults: { increment: count }, ...last },
  });
  await keepFaults(seen, now);
}

/** The faults of the hours from `since` on, and where the last of them was. */
export async function faultsSince(since: Date) {
  const hours = await prisma.platformFaultHour.findMany({
    where: { hour: { gte: since } },
    orderBy: { hour: "desc" },
  });
  return { count: hours.reduce((sum, row) => sum + row.faults, 0), last: hours[0] };
}
