/**
 * Messaging — THE ONE DOOR. Every read and write of a conversation starts here.
 *
 * The owner's rule (ق-262, spec §٢-١): every store's messages are its own. A
 * party is either a shopper or a STORE — never a merchant: a merchant who owns two
 * stores reaches each inbox through that store's slug, under `requireStoreActor`,
 * which already refuses a session bound to another store. So the store id that
 * arrives here is the one the guard resolved from the path and the session, and
 * the lookup below cannot return another store's conversation, nor say that one
 * exists: a conversation outside the party is «not found», never «forbidden».
 */
import { Prisma } from "@prisma/client";
import { dbForMarket, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";

export type Party = { side: "shopper"; shopperId: string } | { side: "store"; storeId: string };
export type Author =
  | { kind: "shopper"; id: string }
  | { kind: "merchant" | "staff"; id: string }
  | { kind: "assistant" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const partyKey = (party: Party) =>
  party.side === "shopper"
    ? { partyKind: "shopper", partyId: party.shopperId }
    : { partyKind: "store", partyId: party.storeId };

/**
 * Where this party's conversations are read: the store's own cell for a store; for a shopper, the
 * market's (his conversations span stores, and every market store lives there — ق-255).
 */
export const readerFor = (party: Party) =>
  party.side === "store" ? dbForStore(party.storeId) : Promise.resolve(dbForMarket());

/** The where-clause that confines every query to the party's own conversations. */
export const partyWhere = (party: Party) =>
  party.side === "shopper" ? { shopperId: party.shopperId } : { storeId: party.storeId };

export const CONVERSATION_SELECT = {
  id: true,
  storeId: true,
  shopperId: true,
  orderId: true,
  status: true,
  assistantActive: true,
  assistantMisses: true,
  blockedBy: true,
  lastMessageAt: true,
  shopperLastAt: true,
  storeLastAt: true,
  createdAt: true,
  store: { select: { slug: true, name: true } },
  shopper: { select: { fullName: true } },
} as const;
export type ConversationRow = Prisma.ConversationGetPayload<{
  select: typeof CONVERSATION_SELECT;
}>;

/** The conversation, if this party takes part in it. 404 otherwise — whoever owns it. */
export async function conversationFor(party: Party, conversationId: string) {
  const notFound = new HttpError(404, "CONVERSATION_NOT_FOUND", "المحادثة غير موجودة.");
  if (!UUID.test(conversationId)) throw notFound;
  const row = await (await readerFor(party)).conversation.findFirst({
    where: {
      id: conversationId,
      ...partyWhere(party),
      participants: { some: { ...partyKey(party), leftAt: null } },
    },
    select: CONVERSATION_SELECT,
  });
  if (!row) throw notFound;
  return row;
}

/** Has the OTHER side written since this party last read? */
function isUnread(
  party: Party,
  row: Pick<ConversationRow, "assistantActive" | "shopperLastAt" | "storeLastAt">,
  lastReadAt: Date | undefined
) {
  const read = lastReadAt ?? new Date(0);
  if (party.side === "shopper") return Boolean(row.storeLastAt && row.storeLastAt > read);
  // While the assistant answers for the store, the store is not being waited on.
  return !row.assistantActive && Boolean(row.shopperLastAt && row.shopperLastAt > read);
}

/** How many of the party's conversations hold something unread. */
export async function unreadCount(party: Party) {
  const { partyKind, partyId } = partyKey(party);
  const scope =
    party.side === "shopper"
      ? Prisma.sql`c.shopper_id = ${party.shopperId}::uuid AND c.store_last_at > p.last_read_at`
      : Prisma.sql`c.store_id = ${party.storeId}::uuid AND NOT c.assistant_active
          AND c.shopper_last_at > p.last_read_at`;
  const [row] = await (await readerFor(party)).$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM conversations c
    JOIN conversation_participants p ON p.conversation_id = c.id
      AND p.party_kind = ${partyKind} AND p.party_id = ${partyId}::uuid AND p.left_at IS NULL
    WHERE ${scope}`;
  return Number(row?.count ?? 0);
}

export async function markRead(
  party: Party,
  conversation: { id: string; storeId: string },
  at = new Date()
) {
  await (await dbForStoreWrite(conversation.storeId)).conversationParticipant.updateMany({
    where: { conversationId: conversation.id, ...partyKey(party), lastReadAt: { lt: at } },
    data: { lastReadAt: at },
  });
}

/** What either side sees of the conversation itself. The store sees a name — no phone, no email. */
export function conversationView(party: Party, row: ConversationRow, lastReadAt?: Date) {
  return {
    id: row.id,
    status: row.status,
    assistantActive: row.assistantActive,
    blocked: row.blockedBy ? { by: row.blockedBy, byMe: row.blockedBy === party.side } : null,
    store: row.store,
    ...(party.side === "store" ? { customer: { name: row.shopper.fullName ?? "زبون" } } : {}),
    orderId: row.orderId,
    unread: isUnread(party, row, lastReadAt),
    lastMessageAt: row.lastMessageAt,
    createdAt: row.createdAt,
  };
}

export const MESSAGE_SELECT = {
  id: true,
  authorKind: true,
  authorId: true,
  kind: true,
  body: true,
  card: true,
  createdAt: true,
  deletedAt: true,
} as const;
type MessageRow = Prisma.ConversationMessageGetPayload<{ select: typeof MESSAGE_SELECT }>;

/** A deleted message keeps its place and its author; its text and card are gone. */
export function messageView(party: Party, row: MessageRow) {
  const mine =
    party.side === "shopper"
      ? row.authorKind === "shopper"
      : row.authorKind === "merchant" || row.authorKind === "staff";
  return {
    id: row.id,
    authorKind: row.authorKind,
    mine,
    kind: row.kind,
    body: row.deletedAt ? "" : row.body,
    card: row.deletedAt ? null : row.card,
    deleted: Boolean(row.deletedAt),
    createdAt: row.createdAt,
  };
}
