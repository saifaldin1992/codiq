/**
 * Phase 32 (ق-270, ق-282) — inviting a person who already works on the platform to the
 * merchant's own team (owner's decision أ: a mail, answered within seven days).
 *
 * The owner confirms he means that person; nothing else changes on his side. The membership is
 * created SWITCHED OFF with `invited_at` set — the database refuses an active one that is still
 * an invitation — and the person is mailed a link to one of the merchant's stores. Only he
 * switches it on, by signing in there with his own password and accepting (auth/merchant-
 * invitation.ts). No password is accepted in this branch: his stays his (ق-228).
 *
 * Inviting again someone whose invitation is still unanswered — or ran out — renews it and mails
 * him again; someone already on the team is a named 409.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../auth/auth.errors.js";
import { signalOutboxWork } from "../jobs/outbox-signal.js";
import { teamEvent } from "./merchant-team.service.js";

/** ق-282 (owner, أ): an unanswered invitation lapses after a week. */
const INVITATION_DAYS = 7;
const DAY_MS = 24 * 3600 * 1000;

export const invitationExpiresAt = (invitedAt: Date) =>
  new Date(invitedAt.getTime() + INVITATION_DAYS * DAY_MS);

/** What the owner's list says about a member who has not answered yet. */
export function invitationState(invitedAt: Date | null) {
  if (!invitedAt) return { invitationPending: false, invitationExpired: false };
  const expiresAt = invitationExpiresAt(invitedAt);
  return {
    invitationPending: true,
    invitationExpired: expiresAt <= new Date(),
    invitationExpiresAt: expiresAt,
  };
}

export async function inviteExistingStaff<S extends Prisma.MerchantMembershipSelect>(
  merchantId: string,
  staffId: string,
  email: string,
  input: { roleCode: string; temporaryPassword?: string; displayName?: string },
  select: S
) {
  if (input.temporaryPassword !== undefined || input.displayName !== undefined)
    throw new HttpError(
      400,
      "INVITATION_TAKES_NO_PASSWORD",
      "الدعوة لا تحمل كلمة مرور ولا اسماً: يدخل بحسابه هو، ولا يتغيّر شيءٌ فيه."
    );
  const store = await prisma.store.findFirst({
    where: { merchantId, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, slug: true },
  });
  if (!store)
    throw new HttpError(409, "INVITATION_NEEDS_A_STORE", "افتح متجراً أوّلاً — منه يدخل المدعوّ.");
  return prisma.$transaction(async (tx) => {
    const live = await tx.merchantMembership.findFirst({
      where: { merchantId, staffId, deletedAt: null },
      select: { id: true, invitedAt: true },
    });
    if (live && !live.invitedAt)
      throw new HttpError(409, "MERCHANT_MEMBER_EXISTS", "هذا الشخص في فريقك الإداري أصلاً.");
    const invitedAt = new Date();
    const row = live
      ? await tx.merchantMembership.update({
          where: { id: live.id },
          data: { invitedAt, roleCode: input.roleCode },
          select: { id: true },
        })
      : await tx.merchantMembership.create({
          data: { merchantId, staffId, roleCode: input.roleCode, isActive: false, invitedAt },
          select: { id: true },
        });
    await teamEvent(tx, merchantId, row.id, "invited", { roleCode: input.roleCode, email });
    await mailInvitation(tx, { merchantId, store, membershipId: row.id, email, invitedAt, input });
    return tx.merchantMembership.findUniqueOrThrow({ where: { id: row.id }, select });
  });
}

/** Sent in the inviting transaction: no invitation exists that he was not told about. */
async function mailInvitation(
  tx: Prisma.TransactionClient,
  args: {
    merchantId: string;
    store: { id: string; slug: string };
    membershipId: string;
    email: string;
    invitedAt: Date;
    input: { roleCode: string };
  }
) {
  const merchant = await tx.merchant.findUniqueOrThrow({
    where: { id: args.merchantId },
    select: { businessName: true },
  });
  await tx.notificationOutbox.create({
    data: {
      storeId: args.store.id,
      eventType: "merchant_team.invited",
      recipientKind: "account",
      channel: "email",
      recipient: args.email,
      dedupeKey: `merchant_team.invited:${args.membershipId}:${args.invitedAt.getTime()}`,
      payload: {
        businessName: merchant.businessName,
        roleCode: args.input.roleCode,
        days: INVITATION_DAYS,
        loginPath: `/staff/login?store=${encodeURIComponent(args.store.slug)}`,
      },
    },
  });
  // Nudged now; the worker also finds the row on its own next pass.
  signalOutboxWork();
}
