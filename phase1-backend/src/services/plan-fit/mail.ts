/** ق-559 — one mail with the move to a smaller plan, when he has more than it has room for. */
import type { Prisma } from "@prisma/client";
import { NOTHING_CHOSEN, whatStays } from "./stays.js";
import type { Room } from "./room.js";
import { any, whatGoes } from "./view.js";

export async function mailPlanFit(
  tx: Prisma.TransactionClient,
  merchantId: string,
  { planName, room, day }: { planName: string; room: Room; day: Date }
) {
  const goes = await whatGoes(
    tx,
    merchantId,
    await whatStays(tx, merchantId, room, NOTHING_CHOSEN)
  );
  if (!any(goes)) return;
  const { email } = await tx.merchant.findUniqueOrThrow({
    where: { id: merchantId },
    select: { email: true },
  });
  await tx.notificationOutbox.create({
    data: {
      eventType: "subscription.plan_fit",
      recipientKind: "account",
      channel: "email",
      recipient: email,
      payload: { merchantId, planName, room, goes, on: day.toISOString() },
    },
  });
}
