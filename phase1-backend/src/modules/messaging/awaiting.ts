/**
 * ق-498 — the messages that wait for the platform: a store's thread with it, a conversation a
 * store passed up, and a reported message. Counted here, the one door to the messaging tables.
 */
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import type { MessagesAwaiting } from "../../services/platform-awaiting.js";

export async function messagesAwaitingPlatform(): Promise<MessagesAwaiting> {
  const db = dbForPlatformDesk();
  const [threads, escalations, reports] = await Promise.all([
    db.platformThread.count({ where: { status: "waiting_platform" } }),
    db.conversation.count({
      where: { escalatedAt: { not: null }, escalationResolvedAt: null },
    }),
    db.conversationReport.count({ where: { status: "open" } }),
  ]);
  return { threads, escalations, reports };
}
