/**
 * Phase 32 (ق-276) — removing a member of the merchant's own team. Here, not in the team module,
 * because this directory is the one place a `deletedAt` is written (PG-2).
 */
import { prisma } from "../../db/prisma.js";
import { staffStillEmployed } from "./still-employed.js";
import { endSessions, lockMember, teamEvent } from "../merchant-team.service.js";

/**
 * Removing a member ends his sessions. ق-227: if no team anywhere — a store's or a merchant's —
 * still employs him, the identity releases its address, as a store removal does.
 */
export async function removeMerchantMember(merchantId: string, id: string) {
  await prisma.$transaction(async (tx) => {
    const current = await lockMember(tx, merchantId, id);
    const at = new Date();
    await tx.merchantMembership.update({
      where: { id },
      data: { deletedAt: at, isActive: false },
    });
    await endSessions(tx, id, at);
    await teamEvent(tx, merchantId, id, "removed", { roleCode: current.roleCode });
    if (!(await staffStillEmployed(tx, current.staffId, null))) {
      await tx.staff.update({ where: { id: current.staffId }, data: { deletedAt: at } });
      await tx.staffSession.updateMany({
        where: { staffId: current.staffId, revokedAt: null },
        data: { revokedAt: at },
      });
    }
  });
  return { removed: true };
}

/**
 * ق-282: the person said no to the owner's invitation. The pending row is removed — it never
 * held a session or a seat — and the owner's history records the answer.
 */
export async function declineMerchantInvitation(merchantId: string, membershipId: string) {
  await prisma.$transaction(async (tx) => {
    const declined = await tx.merchantMembership.updateMany({
      where: { id: membershipId, merchantId, isActive: false, invitedAt: { not: null } },
      data: { deletedAt: new Date() },
    });
    if (declined.count === 1) await teamEvent(tx, merchantId, membershipId, "invitation_declined");
  });
}
