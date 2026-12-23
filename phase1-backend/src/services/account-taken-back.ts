/**
 * ق-417 — what a new password ends besides the sessions: an open change of the sign-in address,
 * which somebody else may have asked for, and the count of wrong second-step codes.
 */
import type { Prisma } from "@prisma/client";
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
}
