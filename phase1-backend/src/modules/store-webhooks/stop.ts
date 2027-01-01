/**
 * ق-568 — an address nothing reaches any more: it is stopped once, and its merchant is told by mail
 * with the host's name alone (the rest of an address may carry a key of his system's).
 */
import type { dbForStoreWrite } from "../../db/tenant-router.js";
import { signalOutboxWork } from "../../jobs/outbox-signal.js";
import { logger } from "../../logging/logger.js";

type Db = Awaited<ReturnType<typeof dbForStoreWrite>>;

const FACTS = {
  storeId: true,
  url: true,
  store: { select: { name: true, slug: true, merchant: { select: { email: true } } } },
} as const;

export async function stopAddress(db: Db, id: string, lastStatus: number | null, now: Date) {
  const stopped = await db.$transaction(async (tx) => {
    const { count } = await tx.storeWebhook.updateMany({
      where: { id, disabledAt: null },
      data: { disabledAt: now },
    });
    if (count === 0) return false;
    const { storeId, url, store } = await tx.storeWebhook.findUniqueOrThrow({
      where: { id },
      select: FACTS,
    });
    await tx.notificationOutbox.create({
      data: {
        storeId,
        eventType: "store.webhook_stopped",
        recipientKind: "merchant",
        channel: "email",
        recipient: store.merchant.email,
        payload: {
          ...{ storeName: store.name, storeSlug: store.slug },
          ...{ host: new URL(url).host, lastStatus },
        },
      },
    });
    return true;
  });
  if (!stopped) return;
  logger.warn("webhook.disabled", { webhookId: id });
  signalOutboxWork();
}
