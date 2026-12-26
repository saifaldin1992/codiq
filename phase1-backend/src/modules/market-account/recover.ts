/**
 * ق-518 (ق-389) — «نسيت كلمة المرور» by a code to the number. Whoever reads the code holds the
 * number, so the account that uses it is his: he chooses a password and is signed in.
 *
 * Asking says the same for a number with no account (services/phone-codes/codes.ts), and so does
 * a wrong code.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { createPasswordHash, createTypedSession } from "../../auth/identity.js";
import { prisma } from "../../db/prisma.js";
import { accountTakenBack } from "../../services/account-taken-back.js";
import { invalidateLiveResetTokens } from "../../services/password-reset/tokens.js";
import { readCode, sendCodeQuietly } from "../../services/phone-codes/codes.js";
import { codeSender, type PhoneChannel } from "../../services/phone-codes/provider.js";
import { revokeAllSessionsWithin } from "../../services/session.service.js";
import { phoneOrThrow } from "./password-auth.js";

const asked = (phone: string) => ({
  ...{ place: { storeId: null }, purpose: "recover" as const, to: phone },
  signedBy: "كودك ماركت",
});

const accountOf = (db: Pick<Prisma.TransactionClient, "shopper">, phoneNormalized: string) =>
  db.shopper.findFirst({
    where: { phoneNormalized, isActive: true },
    select: { id: true, phoneVerifiedAt: true, _count: { select: { partnerLinks: true } } },
  });

export async function sendRecoveryCode(rawPhone: string, channel: PhoneChannel) {
  const phone = phoneOrThrow(rawPhone);
  if (!codeSender())
    throw new HttpError(409, "PHONE_CODES_OFF", "استعد كلمة المرور من بريدك الإلكترونيّ.");
  await sendCodeQuietly(asked(phone), channel, (await accountOf(prisma, phone)) !== null);
}

/**
 * Nobody had confirmed this number before: what the account was given by whoever opened it — an
 * address that recovers it, a browser that is notified — is not known to be its holder's.
 */
async function leaveOnlyHis(tx: Prisma.TransactionClient, shopperId: string) {
  await tx.pushSubscription.deleteMany({ where: { shopperId } });
  return { email: null, emailVerifiedAt: null };
}

export async function recoverByCode(input: { phone: string; code: string; password: string }) {
  const phone = phoneOrThrow(input.phone);
  // First: a password the policy refuses does not spend his code.
  const passwordHash = await createPasswordHash(input.password);
  await readCode(asked(phone), input.code);
  const now = new Date();
  const shopper = await prisma.$transaction(async (tx) => {
    const account = await accountOf(tx, phone);
    if (!account)
      throw new HttpError(422, "CODE_SPENT", "الرمز غير صحيح، وانتهت محاولاته. اطلب رمزاً جديداً.");
    const known = account.phoneVerifiedAt !== null || account._count.partnerLinks > 0;
    const row = await tx.shopper.update({
      where: { id: account.id },
      data: {
        ...{ passwordHash, phoneVerifiedAt: account.phoneVerifiedAt ?? now, lastLoginAt: now },
        ...(known ? {} : await leaveOnlyHis(tx, account.id)),
      },
    });
    await invalidateLiveResetTokens(tx, "shopper", account.id, "password_changed", now);
    await accountTakenBack(tx, "shopper", account.id, now);
    await revokeAllSessionsWithin(tx, "shopper", account.id, now);
    return row;
  });
  return { token: await createTypedSession("shopper", shopper.id), shopper };
}
