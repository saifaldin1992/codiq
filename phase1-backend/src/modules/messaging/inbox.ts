/**
 * Messaging — the inbox of each side, a conversation's thread, and how a conversation begins.
 *
 * One conversation per store and shopper: the store's whole history with him in one place,
 * and the shopper who bought from two stores has two (spec §٢-١).
 */
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import { listedStoreTenant } from "../market-stores/directory.service.js";
import {
  CONVERSATION_SELECT,
  conversationFor,
  conversationView,
  markRead,
  MESSAGE_SELECT,
  messageView,
  partyKey,
  partyWhere,
  unreadCount,
  type Author,
  type ConversationRow,
  type Party,
} from "./access.js";
import { greeting } from "./assistant.js";
import { append, assertOpen, limit } from "./thread.js";

const THREAD_PAGE = 100;
const THREAD_KIND = "messages-thread";

export async function inbox(
  party: Party,
  query: { status?: string; cursor?: string; limit?: unknown }
) {
  const kind = `messages-${party.side}`;
  const max = parseListLimit(query.limit, 50, 20);
  const cursor = decodeListCursor(kind, query.cursor);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await prisma.conversation.findMany({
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
  if (query.after) return newerThan(party, row, query.after);
  const cursor = decodeListCursor(THREAD_KIND, query.cursor);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await prisma.conversationMessage.findMany({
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
  if (!cursor) await markRead(party, row.id, page[0]?.createdAt ?? new Date());
  return {
    conversation: conversationView(party, row, new Date(8.64e15)),
    messages: page.reverse().map((message) => messageView(party, message)),
    nextCursor,
  };
}

async function newerThan(party: Party, row: ConversationRow, after: string) {
  const anchor = await prisma.conversationMessage.findFirst({
    where: { id: after, conversationId: row.id },
    select: { id: true, createdAt: true },
  });
  if (!anchor) throw new HttpError(404, "MESSAGE_NOT_FOUND", "الرسالة غير موجودة.");
  const rows = await prisma.conversationMessage.findMany({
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
  if (rows.length) await markRead(party, row.id, rows.at(-1)!.createdAt);
  return {
    conversation: conversationView(party, row, new Date(8.64e15)),
    messages: rows.map((message) => messageView(party, message)),
    // A poll is never paged backwards: it brings up to a hundred new messages, and asks again.
    nextCursor: null,
  };
}

async function existing(storeId: string, shopperId: string) {
  return prisma.conversation.findFirst({
    where: { kind: "store_customer", storeId, shopperId },
    select: { id: true },
  });
}

async function create(
  storeId: string,
  shopperId: string,
  orderId: string | null,
  fromStore: boolean
) {
  try {
    return await prisma.conversation.create({
      data: {
        kind: "store_customer",
        storeId,
        shopperId,
        orderId,
        // The store that begins speaks for itself: no assistant in a conversation it opened.
        assistantActive: !fromStore,
        participants: {
          create: [
            { partyKind: "shopper", partyId: shopperId },
            { partyKind: "store", partyId: storeId },
          ],
        },
      },
      select: { id: true },
    });
  } catch (error) {
    // Two first messages at once: the unique index answers the second with the first's row.
    if ((error as { code?: string }).code === "P2002") {
      const row = await existing(storeId, shopperId);
      if (row) return row;
    }
    throw error;
  }
}

/** The shopper talks to a store in the market. The assistant greets him. */
export async function shopperOpen(
  shopperId: string,
  input: { storeSlug: string; orderId?: string }
) {
  const party: Party = { side: "shopper", shopperId };
  const store = await listedStoreTenant(input.storeSlug);
  if (input.orderId) {
    const order = await prisma.storeOrder.findFirst({
      where: { id: input.orderId, storeId: store.id, customer: { shopperId } },
      select: { id: true },
    });
    if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "الطلب غير موجود.");
  }
  const found = await existing(store.id, shopperId);
  if (found) return { status: 200, ...(await thread(party, found.id)) };
  await limit("message_open", shopperId, 20, 86_400_000);
  const row = await create(store.id, shopperId, input.orderId ?? null, false);
  const { name } = await prisma.store.findUniqueOrThrow({
    where: { id: store.id },
    select: { name: true },
  });
  await append(row.id, [{ author: { kind: "assistant" }, draft: greeting(name) }]);
  return { status: 201, ...(await thread(party, row.id)) };
}

/** The store begins — only with a shopper who ordered from it (owner's decision, ق-262). */
export async function storeStart(
  storeId: string,
  author: Author,
  input: { orderId: string; body: string }
) {
  const party: Party = { side: "store", storeId };
  const order = await prisma.storeOrder.findFirst({
    where: { id: input.orderId, storeId },
    select: { id: true, customer: { select: { shopperId: true } } },
  });
  const shopperId = order?.customer?.shopperId;
  if (!order || !shopperId)
    throw new HttpError(404, "ORDER_NOT_FOUND", "الطلب غير موجود في السوق.");
  const found = await existing(storeId, shopperId);
  const row = found ?? (await create(storeId, shopperId, order.id, true));
  assertOpen(await conversationFor(party, row.id));
  await limit("message_store", storeId, 600, 3_600_000);
  await append(row.id, [{ author, draft: { kind: "text", body: input.body } }], {
    assistantActive: false,
    assistantMisses: 0,
    status: "waiting_customer",
  });
  return { status: found ? 200 : 201, ...(await thread(party, row.id)) };
}
