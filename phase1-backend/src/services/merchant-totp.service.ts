/**
 * Ideas study ح-1 — the merchant's OPTIONAL second factor: the owner's design
 * (`account-totp.ts`) over the `merchants` table. Off until he turns it on in
 * «أمان الحساب»; on, `loginMerchant` asks for a code after the password.
 * Sealed under its own purpose, so an owner's ciphertext pasted here fails.
 */
import { prisma } from "../db/prisma.js";
import { TOTP_CLEARED, TOTP_ROW_SELECT, accountTotp, stepIsBehind } from "./account-totp.js";

const merchantTotp = accountTotp({
  purpose: "merchant-totp",
  kind: "merchant",
  find: (id) =>
    prisma.merchant.findUnique({
      where: { id },
      select: TOTP_ROW_SELECT,
    }),
  saveSecret: async (id, sealed) => {
    await prisma.merchant.update({
      where: { id },
      data: { totpSecret: sealed, totpLastStep: null },
    });
  },
  unusedCodes: (id) =>
    prisma.merchantRecoveryCode.findMany({
      where: { merchantId: id, usedAt: null },
      select: { id: true, codeHash: true },
    }),
  enable: async (id, codeHashes, at, step) => {
    await prisma.$transaction(async (tx) => {
      await tx.merchantRecoveryCode.deleteMany({ where: { merchantId: id } });
      await tx.merchantRecoveryCode.createMany({
        data: codeHashes.map((codeHash) => ({ merchantId: id, codeHash })),
      });
      await tx.merchant.update({
        where: { id },
        data: { totpEnabledAt: at, totpLastStep: step },
      });
    });
  },
  disable: async (id) => {
    await prisma.$transaction(async (tx) => {
      await tx.merchantRecoveryCode.deleteMany({ where: { merchantId: id } });
      await tx.merchant.update({
        where: { id },
        data: TOTP_CLEARED,
      });
    });
  },
  spendStep: async (id, step) =>
    (
      await prisma.merchant.updateMany({
        where: { id, ...stepIsBehind(step) },
        data: { totpLastStep: step },
      })
    ).count,
  spendCode: async (codeId, at) =>
    (
      await prisma.merchantRecoveryCode.updateMany({
        where: { id: codeId, usedAt: null },
        data: { usedAt: at },
      })
    ).count,
});

export const merchantTotpStatus = merchantTotp.status;
export const beginMerchantTotp = merchantTotp.begin;
export const confirmMerchantTotp = merchantTotp.confirm;
export const disableMerchantTotp = merchantTotp.disable;
export const verifyMerchantSecondFactor = merchantTotp.verify;
