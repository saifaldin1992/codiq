/**
 * Messaging — writing into a conversation, from either side. Every function takes a conversation
 * that came through `conversationFor` (access.ts), or creates one bound to a store and a buyer.
 */
import { Prisma } from "@prisma/client";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { domainEvents } from "../../events/domain-events.js";
import { consumeStorefrontRateLimit } from "../../services/storefront.service.js";
import {
  BUYER_AUTHORS,
  conversationFor,
  conversationView,
  isBuyer,
  isUuid,
  markRead,
  messageView,
  MESSAGE_SELECT,
  type Author,
  type BuyerParty,
  type ConversationRow,
  type Party,
} from "./access.js";
import { ACTION_LABELS, assistantTurn, type Draft, type Scope } from "./assistant.js";
import { assertWrittenHere } from "./by-whatsapp.js";
import { replyLabel, typicalReplyMinutes } from "./desk-stats.js";
import { newerThan } from "./newer.js";
import type { AssistantAction } from "./schema.js";

type Patch = Prisma.ConversationUpdateInput;
type Entry = { author: Author; draft: Draft };
type Turn = { entries: Entry[]; patch?: Patch };
/** Where the conversation stands when this turn's place in it is taken. */
type Floor = { lastMessageAt: Date; assistantActive: boolean; status: string };

/**
 * One turn at a time (ق-484): the conversation's row is held until the turn is written, so two
 * people writing in the same second are written one after the other, each message later than all
 * before it. A screen that asks for what came after its last message therefore misses none.
 */
async function floorOf(tx: Prisma.TransactionClient, id: string): Promise<Floor> {
  const [floor] = await tx.$queryRaw<Floor[]>`
    SELECT last_message_at AS "lastMessageAt", assistant_active AS "assistantActive", status
    FROM conversations WHERE id = ${id}::uuid FOR UPDATE`;
  if (!floor) throw new HttpError(404, "CONVERSATION_NOT_FOUND", "المحادثة غير موجودة.");
  return floor;
}

/** Each message has its own millisecond: the thread is read in (created_at, id) order. */
function rowsOf(conversationId: string, entries: Entry[], start: number) {
  return entries.map(({ author, draft }, index) => ({
    conversationId,
    authorKind: author.kind,
    authorId: author.kind === "assistant" ? null : author.id,
    kind: draft.kind,
    body: draft.body,
    card: (draft.card ?? Prisma.DbNull) as Prisma.InputJsonValue,
    createdAt: new Date(start + index),
  }));
}

/**
 * Appends a turn's messages in order and moves the conversation along, in one transaction. Any
 * status but «closed» reopens the conversation: `closed_at` lives exactly as long as the closed
 * status. `turnFor` may answer by where the conversation stands now.
 */
async function appendTurn(
  conversation: { id: string; storeId: string },
  turnFor: (floor: Floor) => Turn
) {
  const db = await dbForStoreWrite(conversation.storeId);
  return db.$transaction(async (tx) => {
    const floor = await floorOf(tx, conversation.id);
    const { entries, patch = {} } = turnFor(floor);
    const start = Math.max(Date.now(), floor.lastMessageAt.getTime() + 1);
    const rows = rowsOf(conversation.id, entries, start);
    const last = rows.at(-1)?.createdAt ?? new Date(start);
    const buyerAt = rows.filter((row) => BUYER_AUTHORS.includes(row.authorKind)).at(-1)?.createdAt;
    const storeAt = rows.filter((row) => !BUYER_AUTHORS.includes(row.authorKind)).at(-1)?.createdAt;
    const reopen = patch.status && patch.status !== "closed" ? { closedAt: null } : {};
    const created = [];
    for (const data of rows)
      created.push(await tx.conversationMessage.create({ data, select: MESSAGE_SELECT }));
    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: last,
        ...(buyerAt ? { shopperLastAt: buyerAt } : {}),
        ...(storeAt ? { storeLastAt: storeAt } : {}),
        ...reopen,
        ...patch,
      },
    });
    return { created, last };
  });
}

const append = (conversation: { id: string; storeId: string }, entries: Entry[], patch?: Patch) =>
  appendTurn(conversation, () => ({ entries, patch }));

/** The answer to a send: what it wrote, and what the other side wrote since the screen's last. */
async function answered(
  party: Party,
  row: ConversationRow,
  written: Awaited<ReturnType<typeof appendTurn>>,
  after?: string
) {
  const messages = after ? await newerThan(party, row, after) : null;
  if (messages) return { messages };
  await markRead(party, row, written.last);
  return { messages: written.created.map((message) => messageView(party, message)) };
}

function assertOpen(row: ConversationRow) {
  if (row.blockedBy)
    throw new HttpError(403, "CONVERSATION_BLOCKED", "هذه المحادثة محظورة، ولا تُرسل فيها رسائل.");
}

async function limit(scope: string, key: string, max: number, windowMs: number) {
  await consumeStorefrontRateLimit({ scope, rawKey: key, limit: max, windowMs });
}

const buyerAuthor = (party: BuyerParty): { kind: "shopper" | "customer"; id: string } =>
  party.side === "shopper"
    ? { kind: "shopper", id: party.shopperId }
    : { kind: "customer", id: party.customerId };

const assistantScope = (party: BuyerParty, row: ConversationRow): Scope => ({
  storeId: row.storeId,
  storeSlug: row.store.slug,
  buyer:
    party.side === "shopper" ? { shopperId: party.shopperId } : { customerId: party.customerId },
});

/** The assistant has handed over: the buyer is told how long the store usually takes. */
async function handoverTiming(storeId: string): Promise<Draft[]> {
  const minutes = await typicalReplyMinutes(storeId);
  if (minutes === null) return [];
  return [{ kind: "text", body: `يردّ هذا المتجر عادةً ${replyLabel(minutes)}.` }];
}

/**
 * The buyer writes or presses a button; the assistant, if it is answering, replies. Writing into a
 * closed conversation opens a new round, and — as at Samsung's desk — the assistant takes it first.
 */
export async function buyerSend(
  party: BuyerParty,
  conversationId: string,
  input: { body?: string; action?: AssistantAction; after?: string }
) {
  const row = await conversationFor(party, conversationId);
  assertOpen(row);
  await assertWrittenHere({ from: "buyer", ...assistantScope(party, row), body: input.body });
  const author = buyerAuthor(party);
  await limit(`message_${party.side}`, author.id, 60, 600_000);
  const said: Draft = { kind: "text", body: input.body ?? ACTION_LABELS[input.action!] };
  const reopened = row.status === "closed";
  const toStore: Turn = { entries: [{ author, draft: said }], patch: { status: "waiting_store" } };
  if (!row.assistantActive && !reopened)
    return answered(party, row, await appendTurn(row, () => toStore), input.after);
  const turn = await assistantTurn(
    assistantScope(party, row),
    input,
    reopened ? 0 : row.assistantMisses,
    row.id
  );
  const timing = turn.handOver ? await handoverTiming(row.storeId) : [];
  const assistant: Author = { kind: "assistant" };
  const answers = [...turn.drafts, ...timing].map((draft) => ({ author: assistant, draft }));
  const helped: Turn = {
    entries: [{ author, draft: said }, ...answers],
    patch: turn.handOver
      ? { assistantActive: false, assistantMisses: 0, status: "waiting_store" }
      : { assistantActive: true, assistantMisses: turn.misses, status: "open" },
  };
  // The store may have answered while the assistant was reading: then it is the store's to reply.
  const written = await appendTurn(row, (floor) =>
    floor.assistantActive || floor.status === "closed" ? helped : toStore
  );
  return answered(party, row, written, input.after);
}

/** The store answers (its owner, or staff holding messages.reply); the assistant steps back. */
export async function storeSend(
  storeId: string,
  author: Author,
  conversationId: string,
  { body, after, seesOrders }: { body: string; after?: string; seesOrders: boolean }
) {
  const party: Party = { side: "store", storeId };
  const row = await conversationFor(party, conversationId);
  assertOpen(row);
  const buyer = row.shopperId ? { shopperId: row.shopperId } : { customerId: row.customerId! };
  await assertWrittenHere({ from: "store", storeId, buyer, body, seesOrders });
  await limit("message_store", storeId, 600, 3_600_000);
  const written = await append(row, [{ author, draft: { kind: "text", body } }], {
    assistantActive: false,
    assistantMisses: 0,
    status: "waiting_customer",
  });
  domainEvents.emit("conversation.store_replied", {
    storeId,
    conversationId: row.id,
    shopperId: row.shopperId,
    customerId: row.customerId,
  });
  return answered(party, row, written, after);
}

/** «Delete» hides the text and keeps the trace. Each side deletes only what its side wrote. */
export async function deleteMessage(party: Party, conversationId: string, messageId: string) {
  const row = await conversationFor(party, conversationId);
  const own = isBuyer(party) ? BUYER_AUTHORS : ["merchant", "staff"];
  const notFound = new HttpError(404, "MESSAGE_NOT_FOUND", "الرسالة غير موجودة.");
  if (!isUuid(messageId)) throw notFound;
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
