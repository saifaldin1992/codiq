/**
 * Messaging — what came into a conversation after the last message a screen holds: asked by the
 * screen that waits (`?after=`), and answered to a send too, so the two people who write in the
 * same second each see what the other wrote (ق-484). Reading it marks it read for this side.
 */
import { dbForStore } from "../../db/tenant-router.js";
import {
  markRead,
  MESSAGE_SELECT,
  messageView,
  type ConversationRow,
  type Party,
} from "./access.js";

/** The newest a screen holds at once; one waiting brings up to this many, and asks again. */
export const THREAD_PAGE = 100;

/** Oldest first; null when `after` is no message of this conversation. */
export async function newerThan(party: Party, row: ConversationRow, after: string) {
  const db = await dbForStore(row.storeId);
  const anchor = await db.conversationMessage.findFirst({
    where: { id: after, conversationId: row.id },
    select: { id: true, createdAt: true },
  });
  if (!anchor) return null;
  const rows = await db.conversationMessage.findMany({
    where: {
      conversationId: row.id,
      OR: [
        { createdAt: { gt: anchor.createdAt } },
        { createdAt: anchor.createdAt, id: { gt: anchor.id } },
      ],
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: THREAD_PAGE,
    select: MESSAGE_SELECT,
  });
  if (rows.length) await markRead(party, row, rows.at(-1)!.createdAt);
  return rows.map((message) => messageView(party, message));
}
