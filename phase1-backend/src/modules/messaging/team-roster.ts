/**
 * Messaging ر-ج — who is on a team RIGHT NOW (spec §٢ channels 3 and 4; ق-265).
 *
 * Nothing about membership is stored by messaging. A store's team is its owner and every staff
 * membership that is active, accepted and undeleted, of a person whose account is live; the
 * platform's is its active owner and its active staff who finished enrolling their second
 * factor. The guards ask the same rows on every request, so a removed member is refused at once
 * — and the roster below is what decides who may still be written to one-to-one.
 */
import { dbForPlatformDesk, dbForStore } from "../../db/tenant-router.js";

export type MemberKind = "merchant" | "staff" | "platform_owner" | "platform_staff";
export type Member = { kind: MemberKind; id: string };
export type Named = Member & { name: string };
export type Team = { scope: "store"; storeId: string } | { scope: "platform" };

export const memberKey = (member: Member) => `${member.kind}:${member.id}`;

async function storeRoster(storeId: string): Promise<Named[]> {
  const db = await dbForStore(storeId);
  const store = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchant: { select: { id: true, ownerName: true, businessName: true } } },
  });
  const memberships = await db.storeStaffMembership.findMany({
    where: {
      storeId,
      isActive: true,
      deletedAt: null,
      invitedAt: null,
      staff: { isActive: true, deletedAt: null },
    },
    select: { staff: { select: { id: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });
  const owner = store.merchant;
  return [
    { kind: "merchant", id: owner.id, name: owner.ownerName ?? owner.businessName },
    ...memberships.map(({ staff }) => ({
      kind: "staff" as const,
      id: staff.id,
      name: staff.displayName,
    })),
  ];
}

async function platformRoster(): Promise<Named[]> {
  const db = dbForPlatformDesk();
  const [owners, staff] = await Promise.all([
    db.platformOwner.findMany({
      where: { isActive: true },
      select: { id: true, displayName: true },
      orderBy: { createdAt: "asc" },
    }),
    db.platformStaff.findMany({
      where: { isActive: true, deletedAt: null, totpEnabledAt: { not: null } },
      select: { id: true, displayName: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return [
    ...owners.map((row) => ({
      kind: "platform_owner" as const,
      id: row.id,
      name: row.displayName,
    })),
    ...staff.map((row) => ({ kind: "platform_staff" as const, id: row.id, name: row.displayName })),
  ];
}

export function roster(team: Team): Promise<Named[]> {
  return team.scope === "store" ? storeRoster(team.storeId) : platformRoster();
}

/**
 * Names for authors who are no longer on the team: what they wrote stays under their name,
 * marked as gone. Only ids that appear in this team's own messages are ever asked for.
 */
export async function formerNames(team: Team, gone: Member[]): Promise<Map<string, string>> {
  const ids = (kind: MemberKind) => gone.filter((m) => m.kind === kind).map((m) => m.id);
  const names = new Map<string, string>();
  const put = (kind: MemberKind, rows: { id: string; displayName: string }[]) =>
    rows.forEach((row) => names.set(memberKey({ kind, id: row.id }), row.displayName));
  if (team.scope === "store") {
    const db = await dbForStore(team.storeId);
    const staff = ids("staff");
    if (staff.length)
      put(
        "staff",
        await db.staff.findMany({
          where: { id: { in: staff }, memberships: { some: { storeId: team.storeId } } },
          select: { id: true, displayName: true },
        })
      );
    return names;
  }
  const staff = ids("platform_staff");
  if (staff.length)
    put(
      "platform_staff",
      await dbForPlatformDesk().platformStaff.findMany({
        where: { id: { in: staff } },
        select: { id: true, displayName: true },
      })
    );
  return names;
}
