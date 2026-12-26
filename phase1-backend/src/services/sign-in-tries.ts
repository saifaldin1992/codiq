/**
 * ق-529 — wrong sign-ins to the platform's dashboards, for the owner to read: whose account, from
 * what device, how many, and whether they were stopped. Counted by the hour in one row, so a flood
 * of guesses is one growing number. The password is never kept, and neither is an address that is
 * nobody's.
 */
import { normalizeEmail, toE164 } from "../auth/identity.js";
import { prisma } from "../db/prisma.js";
import { deviceWords } from "./platform-devices.js";

const HOUR_MS = 60 * 60 * 1000;

export type DashboardDoor = "platform_owner" | "platform_staff" | "merchant" | "staff";
type WrongSignIn = {
  door: DashboardDoor;
  /** What was typed: an address, or a merchant's number. */
  identifier: unknown;
  userAgent: string | undefined;
  blocked: boolean;
};

/** The account that was tried, if there is one. */
async function accountOf(door: DashboardDoor, identifier: unknown): Promise<string | null> {
  if (typeof identifier !== "string" || !identifier.trim()) return null;
  const select = { id: true } as const;
  if (door === "merchant" && !identifier.includes("@")) {
    const phoneNormalized = toE164(identifier.trim());
    if (!phoneNormalized) return null;
    return (await prisma.merchant.findFirst({ where: { phoneNormalized }, select }))?.id ?? null;
  }
  const email = normalizeEmail(identifier);
  const living = { where: { email, deletedAt: null }, select };
  const found =
    door === "platform_owner"
      ? await prisma.platformOwner.findUnique({ where: { email }, select })
      : door === "merchant"
        ? await prisma.merchant.findUnique({ where: { email }, select })
        : door === "staff"
          ? await prisma.staff.findFirst(living)
          : await prisma.platformStaff.findFirst(living);
  return found?.id ?? null;
}

export async function noteWrongSignIn(wrong: WrongSignIn, now = new Date()) {
  const hour = new Date(Math.floor(now.valueOf() / HOUR_MS) * HOUR_MS);
  // An address that is not one at all is still a try, on nobody's account.
  const account = await accountOf(wrong.door, wrong.identifier).catch(() => null);
  const blocked = wrong.blocked ? 1 : 0;
  const device = deviceWords(wrong.userAgent);
  await prisma.$executeRaw`
    INSERT INTO platform_sign_in_tries
      (hour, account_kind, account_id, device, tries, blocked, last_at)
    VALUES (${hour}, ${wrong.door}, ${account}::uuid, ${device}, 1, ${blocked}, ${now})
    ON CONFLICT ON CONSTRAINT platform_sign_in_tries_once DO UPDATE
      SET tries = platform_sign_in_tries.tries + 1,
          blocked = platform_sign_in_tries.blocked + ${blocked},
          last_at = GREATEST(platform_sign_in_tries.last_at, ${now})`;
}

/** So many in an hour on his account or one of his team's, and the owner is mailed. */
const MANY_TRIES = 10;

/** The most tries one of the platform's own accounts had in the last hour or so, if many. */
export async function manyTries(now: Date): Promise<number | null> {
  const rows = await prisma.platformSignInTry.groupBy({
    by: ["accountKind", "accountId"],
    where: {
      accountKind: { in: ["platform_owner", "platform_staff"] },
      accountId: { not: null },
      lastAt: { gte: new Date(now.valueOf() - HOUR_MS) },
    },
    _sum: { tries: true, blocked: true },
  });
  const worst = rows
    .filter((row) => (row._sum.tries ?? 0) >= MANY_TRIES || (row._sum.blocked ?? 0) > 0)
    .map((row) => row._sum.tries ?? 0);
  return worst.length ? Math.max(...worst) : null;
}
