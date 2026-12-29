/**
 * ق-417 — what a new password ends besides the sessions: an open change of the sign-in address,
 * which somebody else may have asked for, the count of wrong second-step codes, and the phones
 * that hear about a merchant's orders (ق-566).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { clearSecondFactorAttempts } from "./second-factor-attempts.js";

export async function accountTakenBack(
  tx: Prisma.TransactionClient,
  identityKind: string,
  subjectId: string,
  now: Date
) {
  await tx.emailChangeRequest.updateMany({
    where: { identityKind, subjectId, completedAt: null, cancelledAt: null },
    data: { cancelledAt: now },
  });
  await clearSecondFactorAttempts(identityKind, subjectId, tx);
  await silencePhones(identityKind, subjectId, tx);
}

/**
 * A merchant who ends a device's session ends its notifications with it. A browser is not tied to
 * one session, so all of them stop, and each one he is signed in on says yes again by itself the
 * next time his dashboard opens there (client/src/lib/push.ts, `keepPush`).
 */
export async function silencePhones(
  identityKind: string,
  subjectId: string,
  db: Prisma.TransactionClient = prisma
) {
  if (identityKind === "merchant")
    await db.pushSubscription.deleteMany({ where: { merchantId: subjectId } });
}
