/**
 * The store's saved replies — the ready answers an agent at a service desk keeps for the
 * questions asked every day. Each store has its own, at most fifty; staff who may reply may use
 * and keep them.
 */
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import type { CopySheet } from "../../services/export/sheet-walk.js";
import { isUuid } from "./access.js";

const MAX_PER_STORE = 50;
const KIND = "saved-replies";
const SELECT = { id: true, title: true, body: true, createdAt: true, updatedAt: true } as const;

/** ق-429 — the replies in the store's full copy; at most fifty, so one read. */
export const savedRepliesSheet: CopySheet = {
  file: "saved_replies.csv",
  about: "الردود المحفوظة للمحادثات",
  header: ["title", "body"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeSavedReply.findMany({
      where: { storeId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: SELECT,
    });
    for (const row of rows) await line([row.title, row.body]);
  },
};

export async function listSavedReplies(
  storeId: string,
  query: { cursor?: string; limit?: unknown }
) {
  const max = parseListLimit(query.limit, MAX_PER_STORE, MAX_PER_STORE);
  const cursor = decodeListCursor(KIND, query.cursor);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await (
    await dbForStore(storeId)
  ).storeSavedReply.findMany({
    where: {
      storeId,
      ...(cursor && at
        ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: max + 1,
    select: SELECT,
  });
  const { page, nextCursor } = pageOf(rows, max, (last) =>
    encodeListCursor(KIND, last.createdAt, last.id)
  );
  return { replies: page, nextCursor };
}

const FULL_MESSAGE = "للمتجر خمسون ردّاً جاهزاً — احذف واحداً أوّلاً.";

export async function createSavedReply(storeId: string, input: { title: string; body: string }) {
  const db = await dbForStoreWrite(storeId);
  if ((await db.storeSavedReply.count({ where: { storeId } })) >= MAX_PER_STORE)
    throw new HttpError(409, "SAVED_REPLIES_FULL", FULL_MESSAGE);
  const reply = await db.storeSavedReply.create({ data: { storeId, ...input }, select: SELECT });
  return { reply };
}

async function ownReply(storeId: string, replyId: string) {
  const notFound = new HttpError(404, "SAVED_REPLY_NOT_FOUND", "الردّ الجاهز غير موجود.");
  if (!isUuid(replyId)) throw notFound;
  const row = await (
    await dbForStore(storeId)
  ).storeSavedReply.findFirst({
    where: { id: replyId, storeId },
    select: { id: true },
  });
  if (!row) throw notFound;
  return row;
}

export async function updateSavedReply(
  storeId: string,
  replyId: string,
  input: { title?: string; body?: string }
) {
  const row = await ownReply(storeId, replyId);
  const db = await dbForStoreWrite(storeId);
  const reply = await db.storeSavedReply.update({
    where: { id: row.id },
    data: input,
    select: SELECT,
  });
  return { reply };
}

export async function deleteSavedReply(storeId: string, replyId: string) {
  const row = await ownReply(storeId, replyId);
  await (await dbForStoreWrite(storeId)).storeSavedReply.delete({ where: { id: row.id } });
  return { deleted: true };
}
