/**
 * Phase 32 (ق-270, ق-276) — the owner's team above his stores: managers and accountants.
 *
 * Only the owner manages it (`merchant.team.manage`). A member is a NEW staff identity with a
 * password the owner typed, provisional until the member replaces it (audit 14-ب). Linking a
 * person who already works somewhere on the platform needs his consent, as ق-228 settled for a
 * store's team; that invitation is not built for this team yet, so such an address is refused
 * with the reason.
 *
 * Every change that narrows access — a pause, a role change, a removal — ends the member's open
 * sessions at once (D14-07). Every change is written to `merchant_team_events`. Removal lives in
 * services/soft-delete/merchant-member.ts, the one place a deletedAt is written (PG-2).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../auth/auth.errors.js";
import { createPasswordHash, normalizeEmail } from "../auth/identity.js";
import { assertWithinPlanLimit } from "./entitlement.service.js";

const memberSelect = {
  id: true,
  roleCode: true,
  isActive: true,
  createdAt: true,
  staff: { select: { email: true, displayName: true, passwordSetByProvisionerAt: true } },
} as const;

type MemberRow = Prisma.MerchantMembershipGetPayload<{ select: typeof memberSelect }>;

function present(row: MemberRow) {
  return {
    id: row.id,
    roleCode: row.roleCode,
    isActive: row.isActive,
    createdAt: row.createdAt,
    email: row.staff.email,
    displayName: row.staff.displayName,
    passwordPending: Boolean(row.staff.passwordSetByProvisionerAt),
  };
}

export async function listMerchantTeam(merchantId: string) {
  const rows = await prisma.merchantMembership.findMany({
    where: { merchantId, deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: memberSelect,
  });
  return { members: rows.map(present) };
}

export async function teamEvent(
  tx: Prisma.TransactionClient,
  merchantId: string,
  membershipId: string,
  action: "added" | "role_changed" | "paused" | "resumed" | "removed",
  detail: Prisma.InputJsonObject = {}
) {
  await tx.merchantTeamEvent.create({ data: { merchantId, membershipId, action, detail } });
}

export async function endSessions(
  tx: Prisma.TransactionClient,
  membershipId: string,
  at = new Date()
) {
  await tx.staffSession.updateMany({
    where: { merchantMembershipId: membershipId, revokedAt: null },
    data: { revokedAt: at },
  });
}

export async function addMerchantMember(
  merchantId: string,
  input: { email: string; displayName: string; temporaryPassword: string; roleCode: string }
) {
  const email = normalizeEmail(input.email);
  const displayName = input.displayName.trim();
  if (displayName.length < 2)
    throw new HttpError(400, "INVALID_DISPLAY_NAME", "اسم العرض حرفان على الأقل.");
  const existing = await prisma.staff.findFirst({
    where: { email, deletedAt: null },
    select: { id: true },
  });
  if (existing)
    throw new HttpError(
      409,
      "STAFF_EMAIL_ALREADY_REGISTERED",
      "هذا البريد لموظّف على المنصّة. إضافته إلى فريقك الإداري تحتاج موافقته، ولم تُبنَ دعوتها بعد — استعمل بريداً آخر له الآن."
    );
  await assertWithinPlanLimit(prisma, merchantId, "max_staff");
  const passwordHash = await createPasswordHash(input.temporaryPassword);
  const row = await prisma.$transaction(async (tx) => {
    // Batch 4, ت-٤: the check that holds when two additions arrive together.
    await assertWithinPlanLimit(tx, merchantId, "max_staff");
    const staff = await tx.staff.create({
      data: { email, passwordHash, displayName, passwordSetByProvisionerAt: new Date() },
      select: { id: true },
    });
    const created = await tx.merchantMembership.create({
      data: { merchantId, staffId: staff.id, roleCode: input.roleCode },
      select: memberSelect,
    });
    await teamEvent(tx, merchantId, created.id, "added", { roleCode: input.roleCode, email });
    return created;
  });
  return { member: present(row) };
}

export async function lockMember(tx: Prisma.TransactionClient, merchantId: string, id: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM merchant_memberships
    WHERE id = ${id}::uuid AND merchant_id = ${merchantId}::uuid AND deleted_at IS NULL
    FOR UPDATE`;
  if (locked.length === 0)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "العضو غير موجود في فريقك.");
  return tx.merchantMembership.findUniqueOrThrow({
    where: { id },
    select: { ...memberSelect, staffId: true },
  });
}

export async function updateMerchantMember(
  merchantId: string,
  id: string,
  input: { roleCode?: string; isActive?: boolean }
) {
  const row = await prisma.$transaction(async (tx) => {
    const current = await lockMember(tx, merchantId, id);
    const roleChanged = input.roleCode !== undefined && input.roleCode !== current.roleCode;
    const activeChanged = input.isActive !== undefined && input.isActive !== current.isActive;
    if (!roleChanged && !activeChanged) return current;
    // A resumed member takes his seat back, so the seat must still exist.
    if (activeChanged && input.isActive) await assertWithinPlanLimit(tx, merchantId, "max_staff");
    const updated = await tx.merchantMembership.update({
      where: { id },
      data: {
        ...(roleChanged ? { roleCode: input.roleCode } : {}),
        ...(activeChanged ? { isActive: input.isActive } : {}),
      },
      select: memberSelect,
    });
    if (roleChanged)
      await teamEvent(tx, merchantId, id, "role_changed", {
        from: current.roleCode,
        to: input.roleCode as string,
      });
    if (activeChanged) await teamEvent(tx, merchantId, id, input.isActive ? "resumed" : "paused");
    if (roleChanged || input.isActive === false) await endSessions(tx, id);
    return updated;
  });
  return { member: present(row) };
}
