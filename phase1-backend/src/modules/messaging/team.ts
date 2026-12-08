/**
 * Messaging ر-ج — the team room and one-to-one lines (spec §٢ channels 3 and 4; ق-265).
 *
 * A team is a store (its owner and staff) or the platform (its owner and staff). Each has one
 * room, opened the first time somebody looks, and one line for any two members. Who may read is
 * the guard's question — the route takes the store from the path and the member from the
 * session — and the thread must belong to that same team: a member of store A who knows a
 * thread id of store B reads nothing (404, as for an id that does not exist).
 *
 * Leaving: the guard refuses a removed member on his next request. His lines stay readable to
 * the one who is still there, his messages stay under his name, and nobody can write to him.
 */
import { Prisma } from "@prisma/client";
import { dbForPlatformDesk, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
} from "../../services/list-page.js";
import { isUuid } from "./access.js";
import { limit } from "./thread.js";
import {
  formerNames,
  memberKey,
  roster,
  type Member,
  type MemberKind,
  type Named,
  type Team,
} from "./team-roster.js";

const PAGE = 100;
const MESSAGES_KIND = "team-thread";
const THREAD_SELECT = {
  id: true,
  kind: true,
  aKind: true,
  aId: true,
  bKind: true,
  bId: true,
  lastMessageAt: true,
} as const;
type ThreadRow = {
  id: string;
  kind: string;
  aKind: string | null;
  aId: string | null;
  bKind: string | null;
  bId: string | null;
  lastMessageAt: Date;
};
const notFound = () => new HttpError(404, "TEAM_THREAD_NOT_FOUND", "المحادثة غير موجودة.");

function read(team: Team) {
  return team.scope === "store" ? dbForStore(team.storeId) : Promise.resolve(dbForPlatformDesk());
}
function write(team: Team) {
  return team.scope === "store"
    ? dbForStoreWrite(team.storeId)
    : Promise.resolve(dbForPlatformDesk());
}
const teamWhere = (team: Team) => ({
  scope: team.scope,
  storeId: team.scope === "store" ? team.storeId : null,
});

/** The other member of a one-to-one line, from where `me` stands. */
function otherOf(row: ThreadRow, me: Member): Member | null {
  if (row.kind !== "direct") return null;
  const a = { kind: row.aKind as MemberKind, id: row.aId as string };
  const b = { kind: row.bKind as MemberKind, id: row.bId as string };
  return memberKey(a) === memberKey(me) ? b : a;
}
const inPair = (row: ThreadRow, me: Member) =>
  (row.aKind === me.kind && row.aId === me.id) || (row.bKind === me.kind && row.bId === me.id);

/** The team's room: found, or opened now — two first looks at once still make one room. */
async function roomOf(team: Team): Promise<ThreadRow> {
  const db = await write(team);
  const where = { ...teamWhere(team), kind: "room" };
  const found = await db.teamThread.findFirst({ where, select: THREAD_SELECT });
  if (found) return found;
  try {
    return await db.teamThread.create({ data: where, select: THREAD_SELECT });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
      throw error;
    return db.teamThread.findFirstOrThrow({ where, select: THREAD_SELECT });
  }
}

async function unreadOf(team: Team, me: Member, threadIds: string[]) {
  const db = await read(team);
  const reads = await db.teamRead.findMany({
    where: { threadId: { in: threadIds }, memberKind: me.kind, memberId: me.id },
    select: { threadId: true, readAt: true },
  });
  const since = new Map(reads.map((row) => [row.threadId, row.readAt]));
  const counts = await Promise.all(
    threadIds.map((threadId) =>
      db.teamMessage.count({
        where: {
          threadId,
          createdAt: { gt: since.get(threadId) ?? new Date(0) },
          NOT: { authorKind: me.kind, authorId: me.id },
        },
      })
    )
  );
  return new Map(threadIds.map((id, index) => [id, counts[index]]));
}

/**
 * The member's inbox: the room, his one-to-one lines, and the colleagues he may write to. Bounded
 * by the team's size, so it is one screen, not a paged list.
 */
export async function teamInbox(team: Team, me: Member) {
  const [room, members] = await Promise.all([roomOf(team), roster(team)]);
  const directs = await (
    await read(team)
  ).teamThread.findMany({
    where: {
      ...teamWhere(team),
      kind: "direct",
      OR: [
        { aKind: me.kind, aId: me.id },
        { bKind: me.kind, bId: me.id },
      ],
    },
    orderBy: { lastMessageAt: "desc" },
    take: 200,
    select: THREAD_SELECT,
  });
  const unread = await unreadOf(team, me, [room.id, ...directs.map((row) => row.id)]);
  const names = new Map(members.map((member) => [memberKey(member), member.name]));
  const gone = await formerNames(
    team,
    directs.map((row) => otherOf(row, me) as Member).filter((m) => !names.has(memberKey(m)))
  );
  return {
    room: { id: room.id, unread: unread.get(room.id) ?? 0, lastMessageAt: room.lastMessageAt },
    directs: directs.map((row) => {
      const other = otherOf(row, me) as Member;
      const key = memberKey(other);
      return {
        id: row.id,
        with: {
          ...other,
          name: names.get(key) ?? gone.get(key) ?? "عضو سابق",
          left: !names.has(key),
        },
        unread: unread.get(row.id) ?? 0,
        lastMessageAt: row.lastMessageAt,
      };
    }),
    members: members.filter((member) => memberKey(member) !== memberKey(me)),
  };
}

/** A thread of THIS team that `me` may read: the room, or a line he is one of the two in. */
async function threadFor(team: Team, me: Member, threadId: string): Promise<ThreadRow> {
  if (!isUuid(threadId)) throw notFound();
  const row = await (
    await read(team)
  ).teamThread.findFirst({
    where: { id: threadId, ...teamWhere(team) },
    select: THREAD_SELECT,
  });
  if (!row || (row.kind === "direct" && !inPair(row, me))) throw notFound();
  return row;
}

async function markRead(team: Team, me: Member, threadId: string, at: Date) {
  await (
    await write(team)
  ).teamRead.upsert({
    where: { threadId_memberKind_memberId: { threadId, memberKind: me.kind, memberId: me.id } },
    create: { threadId, memberKind: me.kind, memberId: me.id, readAt: at },
    update: { readAt: at },
  });
}

async function authorNames(team: Team, authors: Member[]) {
  const members = await roster(team);
  const names = new Map(members.map((member) => [memberKey(member), member.name]));
  const gone = await formerNames(
    team,
    authors.filter((author) => !names.has(memberKey(author)))
  );
  return (author: Member) =>
    names.get(memberKey(author)) ?? `${gone.get(memberKey(author)) ?? "عضو"} (لم يعد في الفريق)`;
}

/** A page of a thread, oldest to newest; the first page marks it read for `me`. */
export async function teamThread(team: Team, me: Member, threadId: string, cursorText?: string) {
  const row = await threadFor(team, me, threadId);
  const cursor = decodeListCursor(MESSAGES_KIND, cursorText);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await (
    await read(team)
  ).teamMessage.findMany({
    where: {
      threadId: row.id,
      ...(cursor && at
        ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE + 1,
    select: { id: true, authorKind: true, authorId: true, body: true, createdAt: true },
  });
  const { page, nextCursor } = pageOf(rows, PAGE, (last) =>
    encodeListCursor(MESSAGES_KIND, last.createdAt, last.id)
  );
  if (!cursor) await markRead(team, me, row.id, page[0]?.createdAt ?? new Date());
  const authorOf = (m: (typeof page)[number]) => ({
    kind: m.authorKind as MemberKind,
    id: m.authorId,
  });
  const nameOf = await authorNames(team, page.map(authorOf));
  return {
    thread: { id: row.id, kind: row.kind },
    messages: page.reverse().map((message) => ({
      id: message.id,
      author: nameOf(authorOf(message)),
      mine: memberKey(authorOf(message)) === memberKey(me),
      body: message.body,
      createdAt: message.createdAt,
    })),
    nextCursor,
  };
}

/** Write in the room or a line; nobody writes to a member who has left. */
export async function teamWrite(team: Team, me: Member, threadId: string, body: string) {
  const row = await threadFor(team, me, threadId);
  const other = otherOf(row, me);
  if (other && !(await roster(team)).some((m) => memberKey(m) === memberKey(other)))
    throw new HttpError(409, "TEAM_MEMBER_LEFT", "لم يعد هذا الزميل في الفريق.");
  await limit("team_message", memberKey(me), 120, 600_000);
  const at = new Date();
  const db = await write(team);
  await db.$transaction([
    db.teamMessage.create({
      data: {
        threadId: row.id,
        ...teamWhere(team),
        authorKind: me.kind,
        authorId: me.id,
        body,
        createdAt: at,
      },
    }),
    db.teamThread.update({ where: { id: row.id }, data: { lastMessageAt: at } }),
  ]);
  await markRead(team, me, row.id, at);
  return { sent: true };
}

/** Find or open the one line between `me` and a colleague who is on the team now. */
export async function openDirect(team: Team, me: Member, to: Member) {
  if (memberKey(to) === memberKey(me))
    throw new HttpError(422, "TEAM_SELF_MESSAGE", "لا تُراسل نفسك.");
  const members: Named[] = await roster(team);
  if (!members.some((member) => memberKey(member) === memberKey(to)))
    throw new HttpError(404, "TEAM_MEMBER_NOT_FOUND", "هذا الزميل ليس في الفريق.");
  const [a, b] = [me, to].sort((x, y) => (memberKey(x) < memberKey(y) ? -1 : 1));
  const where = {
    ...teamWhere(team),
    kind: "direct",
    aKind: a.kind,
    aId: a.id,
    bKind: b.kind,
    bId: b.id,
  };
  const db = await write(team);
  const found = await db.teamThread.findFirst({ where, select: { id: true } });
  if (found) return { thread: found };
  try {
    return { thread: await db.teamThread.create({ data: where, select: { id: true } }) };
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
      throw error;
    return { thread: await db.teamThread.findFirstOrThrow({ where, select: { id: true } }) };
  }
}
