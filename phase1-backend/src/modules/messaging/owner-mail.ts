/**
 * ق-477 — a store wrote to the platform: every active owner is mailed at once, so he need not have
 * the desk open to know. One conversation mails at most once an hour; what came inside that hour
 * and was still not read half an hour later is mailed by the unread pass (unread-mail.ts). The
 * mail names the store and its plan and leads to the desk; it never carries the words themselves.
 */
import type { Prisma } from "@prisma/client";

const QUIET_MS = 60 * 60 * 1000;
const PLAN = { where: { status: "active" }, select: { plan: { select: { name: true } } } };
const STORE = { name: true, merchant: { select: { subscriptions: PLAN } } };

export async function mailOwners(tx: Prisma.TransactionClient, storeId: string, now: Date) {
  const quietSince = new Date(now.getTime() - QUIET_MS);
  const { count } = await tx.platformThread.updateMany({
    where: {
      storeId,
      OR: [{ platformNotifiedAt: null }, { platformNotifiedAt: { lte: quietSince } }],
    },
    data: { platformNotifiedAt: now },
  });
  if (count === 0) return false; // mailed within the hour
  const [store, owners] = await Promise.all([
    tx.store.findUniqueOrThrow({ where: { id: storeId }, select: STORE }),
    tx.platformOwner.findMany({ where: { isActive: true }, select: { email: true } }),
  ]);
  await tx.notificationOutbox.createMany({
    data: owners.map(({ email }) => ({
      storeId: null,
      eventType: "platform_message.received",
      recipientKind: "account",
      channel: "email",
      recipient: email,
      payload: {
        ...{ storeName: store.name, planName: store.merchant.subscriptions[0]?.plan.name ?? null },
        path: "/platform/dashboard/messages",
      },
    })),
  });
  return true;
}
