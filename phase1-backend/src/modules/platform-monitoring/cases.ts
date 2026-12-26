/**
 * ق-529 — what is wrong now, as cases: a place that keeps failing, and what the health watch looks
 * for (mail that does not leave, a late backup). A case names its part of the platform, and is red
 * only when it stops a shopper from ordering or a merchant from entering his dashboard.
 */
import { prisma } from "../../db/prisma.js";
import { FAULT_QUIET_MS, FAULT_REPEATS, stoppedStep } from "../../services/platform-fault-log.js";
import { evaluateHealth } from "../../services/platform-health.service.js";
import { heartbeats } from "../../services/platform-heartbeat.js";

/** Stores named under one fault; the count says how many there are. */
const STORES_SHOWN = 50;

const storesOfFault = {
  _count: { select: { stores: true } },
  stores: {
    orderBy: { times: "desc" as const },
    take: STORES_SHOWN,
    select: { times: true, store: { select: { name: true, slug: true, status: true } } },
  },
};

async function openFaults(now: Date) {
  const rows = await prisma.platformFault.findMany({
    where: {
      lastAt: { gt: new Date(now.valueOf() - FAULT_QUIET_MS) },
      times: { gte: FAULT_REPEATS },
    },
    orderBy: [{ times: "desc" }, { id: "asc" }],
    take: 20,
    include: storesOfFault,
  });
  return rows.map((row) => {
    const step = stoppedStep(row.place);
    return {
      subject: `fault:${row.id}`,
      kind: "fault" as string,
      part: row.part,
      colour: step ? ("red" as const) : ("yellow" as const),
      step,
      since: row.openedAt as Date | null,
      times: row.times as number | null,
      storeCount: row._count.stores,
      stores: row.stores.map(({ times, store }) => ({ times, ...store })),
      place: row.place as string | null,
      requestId: row.lastRequestId,
    };
  });
}

/** Of the health watch's checks, what the faults above do not already say. */
const PART_OF_ALERT: Record<string, string> = {
  outbox_dead_letters: "mail",
  outbox_stalled: "mail",
  outbox_failing: "mail",
  backup_late: "copy",
};

async function openAlerts(now: Date) {
  const [checks, told] = await Promise.all([
    evaluateHealth(now),
    prisma.platformHealthAlert.findMany(),
  ]);
  return checks
    .filter((check) => check.failing && PART_OF_ALERT[check.kind])
    .map((check) => ({
      subject: check.kind as string,
      kind: check.kind as string,
      part: PART_OF_ALERT[check.kind],
      colour: "yellow" as const,
      step: null,
      since: told.find((row) => row.kind === check.kind)?.openedAt ?? null,
      times: null,
      storeCount: 0,
      stores: [],
      place: check.kind as string | null,
      requestId: null,
    }));
}

/** The worst first. */
export async function openCases(now: Date) {
  const [faults, alerts] = await Promise.all([openFaults(now), openAlerts(now)]);
  return [...faults, ...alerts].sort(
    (a, b) => Number(b.colour === "red") - Number(a.colour === "red")
  );
}

/** The light: its colour, the case it is about, and when the watch from outside last looked. */
export async function platformLight(now = new Date()) {
  const [cases, beats] = await Promise.all([openCases(now), heartbeats(now)]);
  const [worst] = cases;
  const late = beats.watch.late ? "watch" : beats.jobs.late ? "jobs" : null;
  return {
    colour: worst?.colour ?? (late ? ("yellow" as const) : ("green" as const)),
    about: worst
      ? { kind: worst.kind, part: worst.part, step: worst.step, storeCount: worst.storeCount }
      : null,
    late,
    checkedAt: beats.watch.at,
    cases,
  };
}
