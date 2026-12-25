/**
 * ق-510 — the mail that tells an applicant what was decided: his store is open, or why it is not.
 * Storeless, like the other mails to an account.
 */
import type { Prisma } from "@prisma/client";

export const REGISTRATION_EVENTS: readonly string[] = [
  "account.registration_accepted",
  "account.registration_refused",
];

/** In the decision's own transaction; the caller wakes the outbox once it is committed. */
export async function mailRegistrationDecision(
  tx: Prisma.TransactionClient,
  merchant: { email: string; businessName: string },
  refusedFor?: string
) {
  await tx.notificationOutbox.create({
    data: {
      storeId: null,
      eventType: `account.registration_${refusedFor ? "refused" : "accepted"}`,
      recipientKind: "account",
      channel: "email",
      recipient: merchant.email,
      payload: { name: merchant.businessName, reason: refusedFor ?? null },
    },
  });
}
