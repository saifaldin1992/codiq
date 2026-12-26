/**
 * ق-529 — when the watch from outside last asked, and when the scheduled jobs last ran. A watcher
 * that went quiet turns the owner's light yellow: silence must not look like health.
 */
import { prisma } from "../db/prisma.js";

type Heartbeat = "watch" | "jobs";

/** What the Worker's watch sends with its question; it takes it off every visitor's request. */
export const WATCH_HEADER = "x-codiq-watch";

export const beat = (kind: Heartbeat, now = new Date()) =>
  prisma.platformHeartbeat.upsert({
    where: { kind },
    create: { kind, beatAt: now },
    update: { beatAt: now },
  });

/** Asks the database, and remembers that the watch from outside was the one asking. */
export async function answerWatch(fromWatch: string | undefined) {
  if (fromWatch) await beat("watch");
  else await prisma.$queryRaw`SELECT 1`;
}

/** The Worker looks every five minutes, and the jobs run every half hour: two misses, and a bit. */
const LATE_AFTER_MS: Record<Heartbeat, number> = { watch: 15 * 60_000, jobs: 75 * 60_000 };

/** When each was last seen, and whether that is too long ago. Only a deployed platform is late
 * for one that never came. */
export async function heartbeats(now: Date) {
  const rows = await prisma.platformHeartbeat.findMany();
  const view = (kind: Heartbeat) => {
    const at = rows.find((row) => row.kind === kind)?.beatAt ?? null;
    const late = at
      ? now.valueOf() - at.valueOf() > LATE_AFTER_MS[kind]
      : process.env.NODE_ENV === "production";
    return { at, late };
  };
  return { watch: view("watch"), jobs: view("jobs") };
}
