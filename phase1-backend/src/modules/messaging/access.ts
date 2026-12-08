/**
 * Messaging — THE ONE DOOR. Every read and write of a conversation starts here.
 *
 * The owner's rule (ق-262, spec §٢-١): every store's messages are its own. A party is a buyer — a
 * market shopper, or the store's own storefront customer — or a STORE, never a merchant: a
 * merchant who owns two stores reaches each inbox through that store's slug, under
 * `requireStoreActor`, which already refuses a session bound to another store. A storefront
 * customer is a row of ONE store (`requireStorefrontCustomer`). So the store id that arrives here
 * is one a guard resolved, and the lookup below cannot return another store's conversation, nor
 * say that one exists: a conversation outside the party is «not found», never «forbidden».
 */
import { Prisma } from "@prisma/client";
import { dbForMarket, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";

export type Party =
  | { side: "shopper"; shopperId: string }
  | { side: "customer"; customerId: string; storeId: string }
  | { side: "store"; storeId: string };
export type BuyerParty = Exclude<Party, { side: "store" }>;
export type Author =
  | { kind: "shopper" | "customer"; id: string }
  | { kind: "merchant" | "staff"; id: string }
  /** ر-ب: Codiq support, writing into a conversation one of the two escalated to it. */
  | { kind: "support"; id: string }
  | { kind: "assistant" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);
export const BUYER_AUTHORS = ["shopper", "customer"];
export const isBuyer = (party: Party): party is BuyerParty => party.side !== "store";

export const partyKey = (party: Party) =>
  party.side === "shopper"
    ? { partyKind: "shopper", partyId: party.shopperId }
    : party.side === "customer"
      ? { partyKind: "customer", partyId: party.customerId }
      : { partyKind: "store", partyId: party.storeId };

/**
 * Where this party's conversations are read: the store's own cell for a store and for its
 * customer; for a shopper, the market's (his conversations span stores, all of them listed —
 * ق-255).
 */
export const readerFor = (party: Party) =>
  party.side === "shopper" ? Promise.resolve(dbForMarket()) : dbForStore(party.storeId);

/** The where-clause that confines every query to the party's own conversations. */
export const partyWhere = (party: Party) =>
  party.side === "shopper"
    ? { shopperId: party.shopperId }
    : party.side === "customer"
      ? { customerId: party.customerId, storeId: party.storeId }
      : { storeId: party.storeId };

export const CONVERSATION_SELECT = {
  id: true,
  storeId: true,
  shopperId: true,
  customerId: true,
  orderId: true,
  status: true,
  assistantActive: true,
  assistantMisses: true,
  blockedBy: true,
  closedAt: true,
  escalatedAt: true,
  escalationResolvedAt: true,
  lastMessageAt: true,
  shopperLastAt: true,
  storeLastAt: true,
  createdAt: true,
  store: { select: { slug: true, name: true } },
  shopper: { select: { fullName: true } },
  customer: { select: { fullName: true } },
  ratings: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { closedAt: true, score: true, resolved: true },
  },
} as const;
export type ConversationRow = Prisma.ConversationGetPayload<{
  select: typeof CONVERSATION_SELECT;
}>;

/** The conversation, if this party takes part in it. 404 otherwise — whoever owns it. */
export async function conversationFor(party: Party, conversationId: string) {
  const notFound = new HttpError(404, "CONVERSATION_NOT_FOUND", "المحادثة غير موجودة.");
  if (!isUuid(conversationId)) throw notFound;
  const row = await (
    await readerFor(party)
  ).conversation.findFirst({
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
  if (isBuyer(party)) return Boolean(row.storeLastAt && row.storeLastAt > read);
  // While the assistant answers for the store, the store is not being waited on.
  return !row.assistantActive && Boolean(row.shopperLastAt && row.shopperLastAt > read);
}

/** How many of the party's conversations hold something unread. */
export async function unreadCount(party: Party) {
  const { partyKind, partyId } = partyKey(party);
  const scope =
    party.side === "shopper"
      ? Prisma.sql`c.shopper_id = ${party.shopperId}::uuid AND c.store_last_at > p.last_read_at`
      : party.side === "customer"
        ? Prisma.sql`c.customer_id = ${party.customerId}::uuid
            AND c.store_id = ${party.storeId}::uuid AND c.store_last_at > p.last_read_at`
        : Prisma.sql`c.store_id = ${party.storeId}::uuid AND NOT c.assistant_active
            AND c.shopper_last_at > p.last_read_at`;
  const [row] = await (
    await readerFor(party)
  ).$queryRaw<{ count: bigint }[]>`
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
  await (
    await dbForStoreWrite(conversation.storeId)
  ).conversationParticipant.updateMany({
    where: { conversationId: conversation.id, ...partyKey(party), lastReadAt: { lt: at } },
    data: { lastReadAt: at },
  });
}

/** The rating of the CURRENT closing, if the customer gave one. */
function currentRating(row: ConversationRow) {
  const last = row.ratings[0];
  if (!row.closedAt || !last || last.closedAt.getTime() !== row.closedAt.getTime()) return null;
  return { score: last.score, resolved: last.resolved };
}

/** What either side sees of the conversation. The store sees a name — no phone, no email. */
export function conversationView(party: Party, row: ConversationRow, lastReadAt?: Date) {
  const buyerSide = row.shopperId ? "shopper" : "customer";
  return {
    id: row.id,
    status: row.status,
    assistantActive: row.assistantActive,
    blocked: row.blockedBy
      ? { by: row.blockedBy, byMe: row.blockedBy === (isBuyer(party) ? buyerSide : "store") }
      : null,
    store: row.store,
    ...(party.side === "store"
      ? {
          customer: {
            name: row.shopper?.fullName ?? row.customer?.fullName ?? "زبون",
            channel: row.shopperId ? "market" : "storefront",
          },
        }
      : {}),
    orderId: row.orderId,
    unread: isUnread(party, row, lastReadAt),
    closedAt: row.closedAt,
    rating: currentRating(row),
    // Both sides see that Codiq support was called in, and whether it is done.
    escalation: row.escalatedAt
      ? { at: row.escalatedAt, resolvedAt: row.escalationResolvedAt }
      : null,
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
  const mine = isBuyer(party)
    ? BUYER_AUTHORS.includes(row.authorKind)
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
