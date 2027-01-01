/**
 * Messaging ر-ب — the platform and its stores (spec §٢, channel 2; ق-264).
 *
 * One conversation per STORE, never per merchant: a merchant who owns two stores talks to the
 * platform twice, each in its store's name, as he reads two inboxes — the isolation rule of ق-262
 * holds here too. On the store's side the party is its owner (`requireMerchantStore`): account,
 * billing and compliance are his. On the platform's side the party is the platform: the owner and
 * every staff member holding `merchants.message` share one desk, as Samsung's business support
 * answers an account, not a person — and the store sees «فريق Codiq», never a staff name.
 */
import { dbForPlatformDesk, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { signalOutboxWork } from "../../jobs/outbox-signal.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import { isUuid } from "./access.js";
import { inDeskOrder } from "./desk-order.js";
import { mailOwners } from "./owner-mail.js";
import { limit } from "./thread.js";

type DeskSide = "platform" | "store";

const THREAD_SELECT = {
  id: true,
  storeId: true,
  status: true,
  platformLastAt: true,
  storeLastAt: true,
  platformReadAt: true,
  storeReadAt: true,
  lastMessageAt: true,
  createdAt: true,
  store: {
    select: {
      slug: true,
      name: true,
      merchant: {
        select: {
          businessName: true,
          subscriptions: {
            where: { status: "active" },
            select: { plan: { select: { name: true } } },
          },
        },
      },
    },
  },
} as const;
type ThreadRow = {
  id: string;
  storeId: string;
  status: string;
  platformLastAt: Date | null;
  storeLastAt: Date | null;
  platformReadAt: Date;
  storeReadAt: Date;
  lastMessageAt: Date;
  createdAt: Date;
  store: {
    slug: string;
    name: string;
    merchant: { businessName: string; subscriptions: { plan: { name: string } }[] };
  };
};
const MESSAGE_SELECT = { id: true, authorKind: true, body: true, createdAt: true } as const;
type MessageRow = { id: string; authorKind: string; body: string; createdAt: Date };

const PAGE = 100;
const MESSAGES_KIND = "platform-thread";
const notFound = () => new HttpError(404, "PLATFORM_THREAD_NOT_FOUND", "المحادثة غير موجودة.");

/** Has the other side written since this side last read? */
function unread(side: DeskSide, row: ThreadRow) {
  return side === "platform"
    ? Boolean(row.storeLastAt && row.storeLastAt > row.platformReadAt)
    : Boolean(row.platformLastAt && row.platformLastAt > row.storeReadAt);
}

/** What only the platform reads of a store: whose it is, and on which plan (ق-563). */
const forTheDesk = ({ merchant }: ThreadRow["store"]) => ({
  merchantName: merchant.businessName,
  planName: merchant.subscriptions[0]?.plan.name ?? null,
});

function threadView(side: DeskSide, row: ThreadRow) {
  return {
    id: row.id,
    status: row.status,
    store: { slug: row.store.slug, name: row.store.name },
    ...(side === "platform" ? forTheDesk(row.store) : {}),
    unread: unread(side, row),
    lastMessageAt: row.lastMessageAt,
    createdAt: row.createdAt,
  };
}

function messageView(side: DeskSide, row: MessageRow) {
  const fromPlatform = row.authorKind !== "merchant";
  return {
    id: row.id,
    from: fromPlatform ? "platform" : "store",
    author: fromPlatform ? "فريق كودك" : "المتجر",
    mine: (side === "platform") === fromPlatform,
    body: row.body,
    createdAt: row.createdAt,
  };
}

/** The platform's desk: every store's conversation, in the order of ق-563 (desk-order.ts). */
export async function platformDesk(query: { status?: string; cursor?: string; limit?: unknown }) {
  const max = parseListLimit(query.limit, 50, 20);
  const { ids, nextCursor } = await inDeskOrder(query, max);
  const db = dbForPlatformDesk();
  const rows = await db.platformThread.findMany({
    where: { id: { in: ids } },
    select: THREAD_SELECT,
  });
  const [waiting] = await db.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM platform_threads
    WHERE store_last_at IS NOT NULL AND store_last_at > platform_read_at`;
  return {
    threads: ids.flatMap((id) =>
      rows.filter((row) => row.id === id).map((row) => threadView("platform", row))
    ),
    unreadCount: Number(waiting?.count ?? 0),
    nextCursor,
  };
}

async function messagesOf(row: ThreadRow, cursorText?: string) {
  const cursor = decodeListCursor(MESSAGES_KIND, cursorText);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await (
    await dbForStore(row.storeId)
  ).platformThreadMessage.findMany({
    where: {
      threadId: row.id,
      ...(cursor && at
        ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE + 1,
    select: MESSAGE_SELECT,
  });
  return pageOf(rows, PAGE, (last) => encodeListCursor(MESSAGES_KIND, last.createdAt, last.id));
}

async function markRead(side: DeskSide, row: ThreadRow, at: Date) {
  const field = side === "platform" ? "platformReadAt" : "storeReadAt";
  await (
    await dbForStoreWrite(row.storeId)
  ).platformThread.updateMany({
    where: { id: row.id, [field]: { lt: at } },
    data: { [field]: at },
  });
}

/** A page of the thread, oldest to newest; page one marks it read for this side. */
async function readThread(side: DeskSide, row: ThreadRow, cursor?: string) {
  const { page, nextCursor } = await messagesOf(row, cursor);
  if (!cursor) await markRead(side, row, page[0]?.createdAt ?? new Date());
  return {
    thread: { ...threadView(side, row), unread: false },
    messages: page.reverse().map((message) => messageView(side, message)),
    nextCursor,
  };
}

async function threadById(id: string) {
  if (!isUuid(id)) throw notFound();
  const row = await dbForPlatformDesk().platformThread.findUnique({
    where: { id },
    select: THREAD_SELECT,
  });
  if (!row) throw notFound();
  return row;
}

const threadOfStore = async (storeId: string) =>
  (await dbForStore(storeId)).platformThread.findUnique({
    where: { storeId },
    select: THREAD_SELECT,
  });

export async function platformThread(threadId: string, query: { cursor?: string } = {}) {
  return readThread("platform", await threadById(threadId), query.cursor);
}

/** The store's side: its one conversation with the platform, or none yet. */
export async function storeThread(storeId: string, query: { cursor?: string } = {}) {
  const row = await threadOfStore(storeId);
  if (!row) return { thread: null, messages: [], nextCursor: null };
  return readThread("store", row, query.cursor);
}

/** Writes one message and moves the thread along — the store writing reopens a closed one. */
async function write(
  storeId: string,
  author: { kind: "platform_owner" | "platform_staff" | "merchant"; id: string },
  body: string
) {
  const db = await dbForStoreWrite(storeId);
  const fromPlatform = author.kind !== "merchant";
  const at = new Date();
  const message = await db.$transaction(async (tx) => {
    const thread = await tx.platformThread.upsert({
      where: { storeId },
      create: { storeId },
      update: {},
      select: { id: true, waitingSince: true },
    });
    const created = await tx.platformThreadMessage.create({
      data: { threadId: thread.id, storeId, authorKind: author.kind, authorId: author.id, body },
      select: MESSAGE_SELECT,
    });
    await tx.platformThread.update({
      where: { id: thread.id },
      data: {
        ...{ lastMessageAt: at, waitingSince: fromPlatform ? null : (thread.waitingSince ?? at) },
        ...(fromPlatform
          ? { platformLastAt: at, platformReadAt: at, status: "waiting_store" }
          : { storeLastAt: at, storeReadAt: at, status: "waiting_platform" }),
      },
    });
    if (!fromPlatform) await mailOwners(tx, storeId, at);
    return created;
  });
  if (!fromPlatform) signalOutboxWork();
  const side: DeskSide = fromPlatform ? "platform" : "store";
  return { message: messageView(side, message) };
}

/** The platform writes to a store — opening its conversation if this is the first word. */
export async function platformWrite(
  actor: PlatformActor,
  target: { threadId: string } | { storeSlug: string },
  body: string
) {
  const storeId =
    "threadId" in target ? (await threadById(target.threadId)).storeId : await storeBySlug(target);
  await limit("platform_desk", actor.id, 120, 60 * 60 * 1000);
  const written = await write(storeId, { kind: actor.kind, id: actor.id }, body);
  const row = await threadOfStore(storeId);
  return { ...written, thread: threadView("platform", row!) };
}

async function storeBySlug({ storeSlug }: { storeSlug: string }) {
  const store = await dbForPlatformDesk().store.findFirst({
    where: { slug: storeSlug },
    select: { id: true },
  });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  return store.id;
}

export async function storeWrite(store: { id: string; merchantId: string }, body: string) {
  await limit("platform_desk_store", store.id, 30, 60 * 60 * 1000);
  return write(store.id, { kind: "merchant", id: store.merchantId }, body);
}

/** The platform closes a matter; the store writing again reopens it. */
export async function closeThread(threadId: string) {
  const row = await threadById(threadId);
  await (
    await dbForStoreWrite(row.storeId)
  ).platformThread.update({
    where: { id: row.id },
    data: { status: "closed", waitingSince: null },
  });
  return { thread: threadView("platform", { ...row, status: "closed" }) };
}
