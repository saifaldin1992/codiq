/**
 * Messaging — the inbox of each side, and a conversation's thread. How a conversation begins is in
 * open.ts.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import {
  CONVERSATION_SELECT,
  conversationFor,
  conversationView,
  markRead,
  MESSAGE_SELECT,
  messageView,
  partyKey,
  partyWhere,
  readerFor,
  isBuyer,
  unreadCount,
  type Party,
} from "./access.js";
import { isMuted } from "./desk.js";
import { replyLabel, serviceFigures, typicalReplyMinutes } from "./desk-stats.js";
import { newerThan, THREAD_PAGE } from "./newer.js";

const THREAD_KIND = "messages-thread";

export async function inbox(
  party: Party,
  query: { status?: string; cursor?: string; limit?: unknown }
) {
  const kind = `messages-${party.side}`;
  const max = parseListLimit(query.limit, 50, 20);
  const cursor = decodeListCursor(kind, query.cursor);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await (
    await readerFor(party)
  ).conversation.findMany({
    where: {
      ...partyWhere(party),
      ...(query.status ? { status: query.status } : {}),
      ...(cursor && at
        ? { OR: [{ lastMessageAt: { lt: at } }, { lastMessageAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
    take: max + 1,
    select: {
      ...CONVERSATION_SELECT,
      participants: { where: partyKey(party), select: { lastReadAt: true } },
      messages: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: MESSAGE_SELECT,
      },
    },
  });
  const { page, nextCursor } = pageOf(rows, max, (last) =>
    encodeListCursor(kind, last.lastMessageAt, last.id)
  );
  return {
    conversations: page.map((row) => ({
      ...conversationView(party, row, row.participants[0]?.lastReadAt),
      lastMessage: row.messages[0] ? messageView(party, row.messages[0]) : null,
    })),
    unreadCount: await unreadCount(party),
    // The store sees its own service figures above the list; a buyer has none to see.
    ...(party.side === "store" ? { service: await serviceFigures(party.storeId) } : {}),
    nextCursor,
  };
}

/**
 * The thread, oldest to newest on the page: the newest hundred messages, and `nextCursor` for the
 * hundred before them. The page that polls asks only for what came `after` its last message.
 * Reading it marks it read for this side.
 */
export async function thread(
  party: Party,
  conversationId: string,
  query: { after?: string; cursor?: string } = {}
) {
  const row = await conversationFor(party, conversationId);
  if (query.after) {
    const messages = await newerThan(party, row, query.after);
    if (!messages) throw new HttpError(404, "MESSAGE_NOT_FOUND", "الرسالة غير موجودة.");
    // Never paged backwards: it brings up to a hundred new messages, and is asked again.
    return {
      conversation: conversationView(party, row, new Date(8.64e15)),
      messages,
      nextCursor: null,
    };
  }
  const db = await dbForStore(row.storeId);
  const cursor = decodeListCursor(THREAD_KIND, query.cursor);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await db.conversationMessage.findMany({
    where: {
      conversationId: row.id,
      ...(cursor && at
        ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: THREAD_PAGE + 1,
    select: MESSAGE_SELECT,
  });
  const { page, nextCursor } = pageOf(rows, THREAD_PAGE, (last) =>
    encodeListCursor(THREAD_KIND, last.createdAt, last.id)
  );
  if (!cursor) await markRead(party, row, page[0]?.createdAt ?? new Date());
  const minutes = isBuyer(party) ? await typicalReplyMinutes(row.storeId) : null;
  return {
    conversation: {
      ...conversationView(party, row, new Date(8.64e15)),
      muted: await isMuted(party, row),
      typicalReply: minutes === null ? null : replyLabel(minutes),
    },
    messages: page.reverse().map((message) => messageView(party, message)),
    nextCursor,
  };
}
