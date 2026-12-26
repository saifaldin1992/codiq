/**
 * ق-529 — «الدخول والمحاولات»: the wrong sign-ins of the last day by account, and the devices the
 * owner and his team are signed in on. The owner's page alone: no permission opens it to staff.
 */
import type { SessionClaims } from "../../auth/identity.js";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import type { SIGN_IN_GROUPS } from "./schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const ACCOUNTS_SHOWN = 50;
const DEVICES_SHOWN = 100;

type Group = (typeof SIGN_IN_GROUPS)[number];
const KINDS: Record<Group, string[]> = {
  all: ["platform_owner", "platform_staff", "merchant", "staff"],
  mine: ["platform_owner", "platform_staff"],
  shops: ["merchant", "staff"],
};

type Known = { name: string; email: string | null; isActive?: boolean };

/** Whose each account is. */
async function peopleOf(ids: string[]): Promise<Map<string, Known>> {
  const where = { id: { in: ids } };
  const person = { id: true, email: true, displayName: true } as const;
  const [owners, team, merchants, staff] = await Promise.all([
    prisma.platformOwner.findMany({ where, select: person }),
    prisma.platformStaff.findMany({ where, select: { ...person, isActive: true } }),
    prisma.merchant.findMany({ where, select: { id: true, email: true, businessName: true } }),
    prisma.staff.findMany({ where, select: person }),
  ]);
  return new Map<string, Known>([
    ...[...owners, ...team, ...staff].map(
      ({ id, displayName, ...rest }) => [id, { name: displayName, ...rest }] as const
    ),
    ...merchants.map((row) => [row.id, { name: row.businessName, email: row.email }] as const),
  ]);
}

/** The day's wrong tries, the most tried account first. */
async function triedAccounts(who: Group, since: Date) {
  const rows = await prisma.platformSignInTry.groupBy({
    by: ["accountKind", "accountId"],
    where: { lastAt: { gte: since }, accountKind: { in: KINDS[who] } },
    _sum: { tries: true, blocked: true },
    _max: { lastAt: true },
    orderBy: [{ _sum: { tries: "desc" } }, { accountKind: "asc" }, { accountId: "asc" }],
    take: ACCOUNTS_SHOWN,
  });
  const ids = rows.flatMap((row) => row.accountId ?? []);
  const [people, latest] = await Promise.all([
    peopleOf(ids),
    prisma.platformSignInTry.findMany({
      where: { lastAt: { gte: since }, accountKind: { in: KINDS[who] } },
      orderBy: { lastAt: "desc" },
      distinct: ["accountKind", "accountId"],
      select: { accountKind: true, accountId: true, device: true },
    }),
  ]);
  return rows.map(({ accountKind, accountId, _sum, _max }) => ({
    accountKind,
    accountId,
    ...(people.get(accountId ?? "") ?? { name: null, email: null }),
    tries: _sum.tries ?? 0,
    blocked: (_sum.blocked ?? 0) > 0,
    lastAt: _max.lastAt,
    device:
      latest.find((row) => row.accountKind === accountKind && row.accountId === accountId)
        ?.device ?? null,
  }));
}

/** The day in three numbers: over every account, whichever of them are listed. */
async function dayNumbers(since: Date) {
  const [sum, stopped, newDevices] = await Promise.all([
    prisma.platformSignInTry.aggregate({
      where: { lastAt: { gte: since } },
      _sum: { tries: true },
    }),
    prisma.platformSignInTry.groupBy({
      by: ["accountKind", "accountId"],
      where: { lastAt: { gte: since }, blocked: { gt: 0 }, accountId: { not: null } },
    }),
    prisma.platformAlertLog.count({ where: { kind: "new_device", openedAt: { gte: since } } }),
  ]);
  return { tries: sum._sum.tries ?? 0, stopped: stopped.length, newDevices };
}

const live = (now: Date) => ({ revokedAt: null, expiresAt: { gt: now } });
const SESSION = { id: true, userAgent: true, createdAt: true, lastSeenAt: true } as const;
const NEWEST = [
  { lastSeenAt: { sort: "desc" as const, nulls: "last" as const } },
  { createdAt: "desc" as const },
];

async function openDevices(claims: SessionClaims, now: Date) {
  const [own, team] = await Promise.all([
    prisma.platformOwnerSession.findMany({
      where: live(now),
      orderBy: NEWEST,
      take: DEVICES_SHOWN,
      select: { ...SESSION, platformOwner: { select: { id: true, displayName: true } } },
    }),
    prisma.platformStaffSession.findMany({
      where: { ...live(now), platformStaff: { deletedAt: null } },
      orderBy: NEWEST,
      take: DEVICES_SHOWN,
      select: { ...SESSION, platformStaff: { select: { displayName: true } } },
    }),
  ]);
  return [
    ...own.map(({ platformOwner, ...session }) => ({
      ...session,
      // Null is the one who is looking.
      name: platformOwner.id === claims.subjectId ? null : platformOwner.displayName,
      current: session.id === claims.sessionId,
    })),
    ...team.map(({ platformStaff, ...session }) => ({
      ...session,
      name: platformStaff.displayName,
      current: false,
    })),
  ].sort((a, b) => Number(b.current) - Number(a.current));
}

export async function signInsView(claims: SessionClaims, who: Group, now = new Date()) {
  const since = new Date(now.valueOf() - DAY_MS);
  const [day, accounts, devices] = await Promise.all([
    dayNumbers(since),
    triedAccounts(who, since),
    openDevices(claims, now),
  ]);
  return { day, accounts, devices };
}

/** Ends one device, or every one but this. The one he is on is signed out from the menu. */
export async function endDevices(claims: SessionClaims, sessionId: string | null) {
  if (sessionId === claims.sessionId)
    throw new HttpError(409, "OWN_DEVICE", "هذا جهازك الحالي. اخرج منه من القائمة.");
  const now = new Date();
  const id = sessionId ?? { not: claims.sessionId };
  const where = { id, ...live(now) };
  return prisma.$transaction(async (tx) => {
    const own = await tx.platformOwnerSession.updateMany({ where, data: { revokedAt: now } });
    const team = await tx.platformStaffSession.updateMany({ where, data: { revokedAt: now } });
    const ended = own.count + team.count;
    if (sessionId && !ended)
      throw new HttpError(404, "RESOURCE_NOT_FOUND", "خرج هذا الجهاز من قبل.");
    if (ended)
      await recordPlatformAuditEvent(tx, {
        entityType: "platform_account",
        entityId: claims.subjectId,
        entityLabel: "الأجهزة المفتوحة",
        action: "platform_devices_ended",
        actor: { kind: "platform_owner", id: claims.subjectId },
        metadata: { devices: ended },
      });
    return { ended };
  });
}
