/** ق-529 — «الحالة والأعطال»: the light, the open faults, what was announced, and what ended. */
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { prisma } from "../../db/prisma.js";
import { addIncidentUpdate, openIncident } from "../../services/incidents.service.js";
import { FAULT_QUIET_MS, stoppedStep } from "../../services/platform-fault-log.js";
import { openCases, platformLight } from "./cases.js";

const ENDED_SHOWN = 10;

/** The last faults and alerts that are over, newest first. */
async function endedCases(now: Date) {
  const [faults, alerts] = await Promise.all([
    prisma.platformFault.findMany({
      where: { lastAt: { lte: new Date(now.valueOf() - FAULT_QUIET_MS) } },
      orderBy: { lastAt: "desc" },
      take: ENDED_SHOWN,
      include: { _count: { select: { stores: true } } },
    }),
    prisma.platformAlertLog.findMany({
      where: { closedAt: { not: null }, kind: { notIn: ["server_faults", "sign_in_tries"] } },
      orderBy: { closedAt: "desc" },
      take: ENDED_SHOWN,
    }),
  ]);
  const ended = [
    ...faults.map((row) => ({
      id: row.id,
      kind: "fault",
      part: row.part as string | null,
      step: stoppedStep(row.place),
      times: row.times as number | null,
      storeCount: row._count.stores,
      openedAt: row.openedAt,
      closedAt: row.lastAt,
    })),
    ...alerts.map((row) => ({
      id: row.id,
      kind: row.kind,
      part: null,
      step: null,
      times: null,
      storeCount: 0,
      openedAt: row.openedAt,
      closedAt: row.closedAt as Date,
    })),
  ];
  ended.sort((a, b) => b.closedAt.valueOf() - a.closedAt.valueOf());
  return ended.slice(0, ENDED_SHOWN);
}

/** Announced, and the merchants not yet told that it is over. */
const openAnnouncements = () =>
  prisma.platformAnnouncement.findMany({
    where: { incident: { status: { not: "resolved" } } },
    orderBy: { incident: { startedAt: "desc" } },
    take: 20,
    select: { subject: true, incident: { select: { id: true, title: true, startedAt: true } } },
  });

export async function platformStatus(now = new Date()) {
  const [light, announced, ended, lastCopy] = await Promise.all([
    platformLight(now),
    openAnnouncements(),
    endedCases(now),
    prisma.platformBackup.findFirst({
      orderBy: { finishedAt: "desc" },
      select: { finishedAt: true },
    }),
  ]);
  return {
    ...light,
    announced: announced.map(({ subject, incident }) => ({ subject, ...incident })),
    ended,
    lastCopyAt: lastCopy?.finishedAt ?? null,
  };
}

type Announcement = { subject: string; title: string; message: string };

/** Tells the merchants of an open fault, by the owner's own press: an incident like any other. */
export async function announceFault(actor: PlatformActor, input: Announcement, now = new Date()) {
  const about = (await openCases(now)).find((one) => one.subject === input.subject);
  if (!about) throw new HttpError(409, "FAULT_OVER", "انتهى هذا العطل قبل أن يُعلن.");
  const already = await openAnnouncements();
  if (already.some((one) => one.subject === input.subject))
    throw new HttpError(409, "FAULT_ANNOUNCED", "أُعلن هذا العطل للتجار من قبل.");
  const incident = await openIncident(actor, {
    title: input.title,
    severity: about.colour === "red" ? "major" : "minor",
    publicMessage: input.message,
  });
  await prisma.platformAnnouncement.upsert({
    where: { subject: input.subject },
    create: { subject: input.subject, incidentId: incident.id },
    update: { incidentId: incident.id },
  });
}

export const announceOver = (actor: PlatformActor, incidentId: string, message: string) =>
  addIncidentUpdate(actor, incidentId, { status: "resolved", message });
