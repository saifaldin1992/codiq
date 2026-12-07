/**
 * The mail that tells an existing employee a store invited him (staff.invited).
 * Store-scoped, so the store's operational caps and reply-to apply. It is sent
 * in the inviting transaction: no invitation exists that he was not told about.
 */
import type { Prisma } from "@prisma/client";
import { signalOutboxWork } from "../jobs/outbox-signal.js";

export async function mailStaffInvitation(
  tx: Prisma.TransactionClient,
  input: { storeId: string; membershipId: string; email: string; roleCode: string }
): Promise<void> {
  const store = await tx.store.findUniqueOrThrow({
    where: { id: input.storeId },
    select: { name: true, slug: true },
  });
  await tx.notificationOutbox.create({
    data: {
      storeId: input.storeId,
      eventType: "staff.invited",
      recipientKind: "account",
      channel: "email",
      recipient: input.email,
      dedupeKey: `staff.invited:${input.membershipId}`,
      payload: {
        storeName: store.name,
        roleCode: input.roleCode,
        loginPath: `/staff/login?store=${encodeURIComponent(store.slug)}`,
      },
    },
  });
  // Nudged now; the worker also finds the row on its own next pass.
  signalOutboxWork();
}
