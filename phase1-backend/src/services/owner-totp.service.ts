/**
 * Phase 19-أ — the platform owner's second factor (ق-123). The logic is shared
 * with the merchant's (ح-1) in `account-totp.ts`; this file is the owner's table.
 * Ten recovery codes, because this platform has one owner and nobody above him
 * to restore access.
 *
 * 19-د (D-40): the column holds an AEAD envelope, never the base32 secret.
 * `openSecret` still returns a value written before that change untouched, so an
 * owner already enrolled keeps signing in — his row is re-sealed by
 * `pnpm secrets:encrypt`, or by his next enrolment.
 */
import { prisma } from "../db/prisma.js";
import { TOTP_CLEARED, TOTP_ROW_SELECT, accountTotp, stepIsBehind } from "./account-totp.js";

const ownerTotp = accountTotp({
  purpose: "platform-owner-totp",
  kind: "platform_owner",
  find: (id) =>
    prisma.platformOwner.findUnique({
      where: { id },
      select: TOTP_ROW_SELECT,
    }),
  saveSecret: async (id, sealed) => {
    await prisma.platformOwner.update({
      where: { id },
      data: { totpSecret: sealed, totpLastStep: null },
    });
  },
  unusedCodes: (id) =>
    prisma.platformOwnerRecoveryCode.findMany({
      where: { platformOwnerId: id, usedAt: null },
      select: { id: true, codeHash: true },
    }),
  enable: async (id, codeHashes, at, step) => {
    await prisma.$transaction(async (tx) => {
      await tx.platformOwnerRecoveryCode.deleteMany({ where: { platformOwnerId: id } });
      await tx.platformOwnerRecoveryCode.createMany({
        data: codeHashes.map((codeHash) => ({ platformOwnerId: id, codeHash })),
      });
      await tx.platformOwner.update({
        where: { id },
        data: { totpEnabledAt: at, totpLastStep: step },
      });
    });
  },
  disable: async (id) => {
    await prisma.$transaction(async (tx) => {
      await tx.platformOwnerRecoveryCode.deleteMany({ where: { platformOwnerId: id } });
      await tx.platformOwner.update({
        where: { id },
        data: TOTP_CLEARED,
      });
    });
  },
  spendStep: async (id, step) =>
    (
      await prisma.platformOwner.updateMany({
        where: { id, ...stepIsBehind(step) },
        data: { totpLastStep: step },
      })
    ).count,
  spendCode: async (codeId, at) =>
    (
      await prisma.platformOwnerRecoveryCode.updateMany({
        where: { id: codeId, usedAt: null },
        data: { usedAt: at },
      })
    ).count,
});

export const totpStatus = ownerTotp.status;
/** Step one: a secret and a QR. Nothing is enabled yet. */
export const beginTotpEnrolment = ownerTotp.begin;
export const confirmTotpEnrolment = ownerTotp.confirm;
export const disableTotp = ownerTotp.disable;
export const verifySecondFactor = ownerTotp.verify;
