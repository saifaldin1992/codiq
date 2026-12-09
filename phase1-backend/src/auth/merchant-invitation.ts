/**
 * Phase 32 (ق-282) — the owner's INVITATION to his merchant team, answered at the sign-in door
 * of any of his stores, after the person's own password: that password is the proof that the
 * employee, not the owner who invited him, decides (ق-228).
 *
 *   · no answer yet → 409 STAFF_INVITATION_PENDING — the same question the store invitation
 *                     asks, so the sign-in page answers both alike;
 *   · past seven days → 410 MERCHANT_INVITATION_EXPIRED: the owner must invite him again;
 *   · «decline»     → the invitation is removed, nobody is signed in;
 *   · «accept»      → the membership is switched on (spending the plan's staff seat now), and
 *                     the caller signs him in with it.
 */
import { prisma } from "../db/prisma.js";
import { assertWithinPlanLimit } from "../services/entitlement.service.js";
import { invitationExpiresAt } from "../services/merchant-team-invitation.service.js";
import { teamEvent } from "../services/merchant-team.service.js";
import { declineMerchantInvitation } from "../services/soft-delete/merchant-member.js";
import { HttpError } from "./auth.errors.js";

const ROLE_NAME: Record<string, string> = { manager: "مدير", accountant: "محاسب" };

/** Null when there is nothing to answer here; otherwise what his answer did. */
export async function answerMerchantInvitation(
  staffId: string,
  storeSlug: string,
  invitation: "accept" | "decline" | undefined
): Promise<null | { declined: boolean }> {
  const pending = { isActive: false, invitedAt: { not: null }, deletedAt: null } as const;
  const invited = await prisma.merchantMembership.findFirst({
    where: {
      staffId,
      ...pending,
      merchant: { isActive: true, stores: { some: { slug: storeSlug, isActive: true } } },
    },
    select: {
      id: true,
      roleCode: true,
      invitedAt: true,
      merchantId: true,
      merchant: { select: { businessName: true } },
    },
  });
  if (!invited?.invitedAt) return null;
  if (invitationExpiresAt(invited.invitedAt) <= new Date())
    throw new HttpError(
      410,
      "MERCHANT_INVITATION_EXPIRED",
      `انتهت مدّة دعوة «${invited.merchant.businessName}» (سبعة أيّام). اطلب منه دعوةً جديدة.`
    );
  if (invitation === "decline") {
    await declineMerchantInvitation(invited.merchantId, invited.id);
    return { declined: true };
  }
  if (invitation !== "accept") {
    const storeName = invited.merchant.businessName;
    const role = ROLE_NAME[invited.roleCode] ?? invited.roleCode;
    throw new HttpError(
      409,
      "STAFF_INVITATION_PENDING",
      `دعاك «${storeName}» للانضمام إلى فريقه الإداري بدور «${role}». اقبل الدعوة لتدخل، أو ارفضها.`,
      { invitation: { storeName, roleCode: invited.roleCode } }
    );
  }
  await prisma.$transaction(async (tx) => {
    await assertWithinPlanLimit(tx, invited.merchantId, "max_staff");
    const accepted = await tx.merchantMembership.updateMany({
      where: { id: invited.id, ...pending },
      data: { isActive: true, invitedAt: null },
    });
    if (accepted.count !== 1)
      throw new HttpError(409, "STAFF_INVITATION_GONE", "سُحبت هذه الدعوة — راجع صاحب العمل.");
    await teamEvent(tx, invited.merchantId, invited.id, "invitation_accepted");
  });
  return { declined: false };
}
