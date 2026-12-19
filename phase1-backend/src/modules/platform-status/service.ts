/**
 * ق-332 (المرحلة 24، D-60) — the platform's public status page: what works now, what the team is
 * fixing, and what is planned. The shape every public status page shares (Atlassian Statuspage,
 * and the pages that copy it): a verdict per part of the system, open incidents with their dated
 * updates, recent resolved ones, and announced maintenance.
 *
 * Read only, and verdicts only: no host, no count of anything, no error text — this answers
 * anyone on the internet. Incidents and maintenance are the ones the platform already keeps
 * (ق-250): only their PUBLIC text is read, and a window that concerns one merchant or one store
 * is nobody else's business and is left out. Read through the platform desk's client: incidents
 * and platform-wide windows span stores (tenant-router.ts).
 */
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { evaluateHealth } from "../../services/platform-health.service.js";

const RECENT_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const PUBLIC_SCOPES = ["platform", "service", "capability"];

type Verdict = "operational" | "degraded" | "down";

const INCIDENT = {
  id: true,
  title: true,
  publicMessage: true,
  status: true,
  severity: true,
  startedAt: true,
  resolvedAt: true,
  updates: {
    select: { id: true, status: true, message: true, createdAt: true },
    orderBy: { createdAt: "desc" as const },
    take: 20,
  },
} as const;

async function databaseVerdict(): Promise<Verdict> {
  try {
    await dbForPlatformDesk().$queryRaw`SELECT 1`;
    return "operational";
  } catch {
    return "down";
  }
}

async function messagesVerdict(now: Date): Promise<Verdict> {
  const checks = await evaluateHealth(now);
  return checks.some((check) => check.kind === "outbox_stalled" && check.failing)
    ? "degraded"
    : "operational";
}

function overall(components: { verdict: Verdict }[], open: { severity: string }[]) {
  if (components.some((part) => part.verdict === "down")) return "major_outage";
  if (open.some((incident) => incident.severity !== "minor")) return "major_outage";
  if (open.length > 0 || components.some((part) => part.verdict === "degraded")) return "degraded";
  return "operational";
}

export async function platformStatus(now = new Date()) {
  const database = await databaseVerdict();
  const components = [
    { code: "storefronts", verdict: database === "down" ? ("down" as Verdict) : "operational" },
    { code: "database", verdict: database },
  ];
  if (database === "down") {
    return { overall: "major_outage", components, incidents: [], resolved: [], maintenance: [] };
  }
  components.push({ code: "messages", verdict: await messagesVerdict(now) });
  const since = new Date(now.getTime() - RECENT_DAYS * DAY_MS);
  const db = dbForPlatformDesk();
  const [incidents, resolved, maintenance] = await Promise.all([
    db.incident.findMany({
      where: { status: { not: "resolved" } },
      select: INCIDENT,
      orderBy: { startedAt: "desc" },
      take: 10,
    }),
    db.incident.findMany({
      where: { status: "resolved", resolvedAt: { gte: since } },
      select: INCIDENT,
      orderBy: { resolvedAt: "desc" },
      take: 10,
    }),
    db.maintenanceWindow.findMany({
      where: {
        scope: { in: PUBLIC_SCOPES },
        status: "scheduled",
        cancelledAt: null,
        endsAt: { gt: now },
        startsAt: { lt: new Date(now.getTime() + RECENT_DAYS * DAY_MS) },
      },
      select: { id: true, startsAt: true, endsAt: true, messageAr: true },
      orderBy: { startsAt: "asc" },
      take: 10,
    }),
  ]);
  return {
    overall: overall(components, incidents),
    components,
    incidents,
    resolved,
    maintenance: maintenance.map((row) => ({ ...row, live: row.startsAt <= now })),
  };
}
