/**
 * Messaging — writing into a conversation, from either side. Every function takes a conversation
 * that came through `conversationFor` (access.ts), or creates one bound to a store and a shopper.
 */
import { Prisma } from "@prisma/client";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { consumeStorefrontRateLimit } from "../../services/storefront.service.js";
import {
  conversationFor,
  conversationView,
  markRead,
  messageView,
  MESSAGE_SELECT,
  type Author,
  type ConversationRow,
  type Party,
} from "./access.js";
import { ACTION_LABELS, assistantTurn, type Draft } from "./assistant.js";
import type { AssistantAction } from "./schema.js";

type Patch = Prisma.ConversationUpdateInput;

/**
 * Appends messages in order and moves the conversation along, in one transaction. Each message
 * gets its own millisecond: rows written in one transaction share `now()`, and the thread is read
 * in (created_at, id) order — equal times would shuffle the assistant's answer around.
 */
async function append(
  conversation: { id: string; storeId: string },
  entries: { author: Author; draft: Draft }[],
  patch: Patch = {}
) {
  const start = Date.now();
  const rows = entries.map(({ author, draft }, index) => ({
    conversationId: conversation.id,
    authorKind: author.kind,
    authorId: author.kind === "assistant" ? null : author.id,
    kind: draft.kind,
    body: draft.body,
    card: (draft.card ?? Prisma.DbNull) as Prisma.InputJsonValue,
    createdAt: new Date(start + index),
  }));
  const last = rows.at(-1)?.createdAt ?? new Date(start);
  const shopperAt = rows.filter((row) => row.authorKind === "shopper").at(-1)?.createdAt;
  const storeAt = rows.filter((row) => row.authorKind !== "shopper").at(-1)?.createdAt;
  const db = await dbForStoreWrite(conversation.storeId);
  const created = await db.$transaction(async (tx) => {
    const out = [];
    for (const data of rows)
      out.push(await tx.conversationMessage.create({ data, select: MESSAGE_SELECT }));
    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: last,
        ...(shopperAt ? { shopperLastAt: shopperAt } : {}),
        ...(storeAt ? { storeLastAt: storeAt } : {}),
        ...patch,
      },
    });
    return out;
  });
  return { created, last };
}

function assertOpen(row: ConversationRow) {
  if (row.blockedBy)
    throw new HttpError(403, "CONVERSATION_BLOCKED", "هذه المحادثة محظورة، ولا تُرسل فيها رسائل.");
}

async function limit(scope: string, key: string, max: number, windowMs: number) {
  await consumeStorefrontRateLimit({ scope, rawKey: key, limit: max, windowMs });
}

/** The shopper writes or presses a button; the assistant, if it is still answering, replies. */
export async function shopperSend(
  shopperId: string,
  conversationId: string,
  input: { body?: string; action?: AssistantAction }
) {
  const party: Party = { side: "shopper", shopperId };
  const row = await conversationFor(party, conversationId);
  assertOpen(row);
  await limit("message_shopper", shopperId, 60, 600_000);
  const author: Author = { kind: "shopper", id: shopperId };
  const said: Draft = { kind: "text", body: input.body ?? ACTION_LABELS[input.action!] };
  if (!row.assistantActive) {
    const { created, last } = await append(row, [{ author, draft: said }], {
      status: "waiting_store",
    });
    await markRead(party, row, last);
    return { messages: created.map((message) => messageView(party, message)) };
  }
  const turn = await assistantTurn({ storeId: row.storeId, shopperId }, input, row.assistantMisses);
  const assistant: Author = { kind: "assistant" };
  const { created, last } = await append(
    row,
    [{ author, draft: said }, ...turn.drafts.map((draft) => ({ author: assistant, draft }))],
    turn.handOver
      ? { assistantActive: false, assistantMisses: 0, status: "waiting_store" }
      : { assistantMisses: turn.misses }
  );
  await markRead(party, row, last);
  return { messages: created.map((message) => messageView(party, message)) };
}

/** The store answers (its owner, or staff holding messages.reply); the assistant steps back. */
export async function storeSend(
  storeId: string,
  author: Author,
  conversationId: string,
  body: string
) {
  const party: Party = { side: "store", storeId };
  const row = await conversationFor(party, conversationId);
  assertOpen(row);
  await limit("message_store", storeId, 600, 3_600_000);
  const { created, last } = await append(row, [{ author, draft: { kind: "text", body } }], {
    assistantActive: false,
    assistantMisses: 0,
    status: "waiting_customer",
  });
  await markRead(party, row, last);
  return { messages: created.map((message) => messageView(party, message)) };
}

/** «Delete» hides the text and keeps the trace. Each side deletes only what its side wrote. */
export async function deleteMessage(party: Party, conversationId: string, messageId: string) {
  const row = await conversationFor(party, conversationId);
  const own = party.side === "shopper" ? ["shopper"] : (["merchant", "staff"] as string[]);
  const notFound = new HttpError(404, "MESSAGE_NOT_FOUND", "الرسالة غير موجودة.");
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) throw notFound;
  const db = await dbForStoreWrite(row.storeId);
  const done = await db.conversationMessage.updateMany({
    where: { id: messageId, conversationId: row.id, authorKind: { in: own }, kind: "text" },
    data: { deletedAt: new Date() },
  });
  if (!done.count) throw notFound;
  return { deleted: true };
}

/** Blocking stops both directions. Only the side that blocked may lift it. */
export async function setBlock(party: Party, conversationId: string, block: boolean) {
  const row = await conversationFor(party, conversationId);
  const db = await dbForStoreWrite(row.storeId);
  if (block) {
    if (!row.blockedBy)
      await db.conversation.update({
        where: { id: row.id },
        data: { blockedBy: party.side, blockedAt: new Date() },
      });
  } else if (row.blockedBy) {
    if (row.blockedBy !== party.side)
      throw new HttpError(403, "BLOCK_NOT_YOURS", "الطرف الآخر هو من حظر هذه المحادثة.");
    await db.conversation.update({
      where: { id: row.id },
      data: { blockedBy: null, blockedAt: null },
    });
  }
  const fresh = await conversationFor(party, row.id);
  return { conversation: conversationView(party, fresh) };
}

export { append, assertOpen, limit };
