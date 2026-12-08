/**
 * Messaging ر-ب — announcements to merchants (spec §٢, channel 2; Samsung Members «Notices»).
 *
 * The owner, or a staff member holding `merchants.message`, writes once to every active merchant,
 * or to a segment: those on a plan, those with a store in a governorate, or both. The recipients
 * are FIXED when it is sent — a merchant who joins tomorrow does not find yesterday's notice — so
 * «read by 12 of 40» keeps meaning what it said. Nobody replies to an announcement; a merchant who
 * wants to answer writes to the platform from his store's conversation.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import { GOVERNORATE_KEYS } from "../../services/governorates.js";
import {
  cursorDate,
  decodeListCursor,
  encodeListCursor,
  pageOf,
  parseListLimit,
} from "../../services/list-page.js";
import { isUuid } from "./access.js";

const SENT_KIND = "platform-broadcasts";
const INBOX_KIND = "merchant-broadcasts";

type Audience = { plan?: string; governorate?: string };

async function assertAudience({ plan, governorate }: Audience) {
  if (governorate && !GOVERNORATE_KEYS.includes(governorate))
    throw new HttpError(422, "UNKNOWN_GOVERNORATE", "المحافظة غير معروفة.");
  if (plan && !(await prisma.plan.findUnique({ where: { code: plan }, select: { id: true } })))
    throw new HttpError(422, "UNKNOWN_PLAN", "الخطّة غير موجودة.");
}

/** Every active, approved merchant in the segment — the same SQL counts and delivers. */
function audienceSql({ plan, governorate }: Audience) {
  return Prisma.sql`
    SELECT m.id FROM merchants m
    WHERE m.is_active AND m.approval_status = 'approved'
      ${
        plan
          ? Prisma.sql`AND EXISTS (SELECT 1 FROM merchant_subscriptions s
          JOIN plans p ON p.id = s.plan_id
          WHERE s.merchant_id = m.id AND s.status = 'active' AND p.code = ${plan})`
          : Prisma.empty
      }
      ${
        governorate
          ? Prisma.sql`AND EXISTS (SELECT 1 FROM stores st
          WHERE st.merchant_id = m.id AND st.governorate_key = ${governorate})`
          : Prisma.empty
      }`;
}

export async function sendBroadcast(
  actor: PlatformActor,
  input: { title: string; body: string } & Audience
) {
  await assertAudience(input);
  const broadcast = await prisma.$transaction(async (tx) => {
    const audience = audienceSql(input);
    const [{ count }] = await tx.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count FROM (${audience}) a`;
    const row = await tx.platformBroadcast.create({
      data: {
        title: input.title,
        body: input.body,
        audiencePlan: input.plan ?? null,
        audienceGovernorate: input.governorate ?? null,
        recipients: Number(count),
        authorKind: actor.kind,
        authorId: actor.id,
      },
      select: { id: true, title: true, recipients: true, createdAt: true },
    });
    await tx.$executeRaw`
      INSERT INTO platform_broadcast_recipients (broadcast_id, merchant_id)
      SELECT ${row.id}::uuid, a.id FROM (${audience}) a`;
    await recordPlatformAuditEvent(tx, {
      entityType: "platform_broadcast",
      entityId: row.id,
      entityLabel: row.title,
      action: "broadcast_sent",
      actor,
      metadata: { recipients: row.recipients, plan: input.plan, governorate: input.governorate },
    });
    return row;
  });
  return { broadcast: { ...broadcast, reads: 0 } };
}

function keyset(kind: string, cursorText: string | undefined, field: string) {
  const cursor = decodeListCursor(kind, cursorText);
  const at = cursor ? cursorDate(cursor) : null;
  return cursor && at
    ? { OR: [{ [field]: { lt: at } }, { [field]: at, id: { lt: cursor.id } }] }
    : {};
}

/** What the platform sent, newest first, each with how many have read it. */
export async function sentBroadcasts(query: { cursor?: string; limit?: unknown }) {
  const max = parseListLimit(query.limit, 50, 20);
  const rows = await prisma.platformBroadcast.findMany({
    where: keyset(SENT_KIND, query.cursor, "createdAt"),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: max + 1,
    select: {
      id: true,
      title: true,
      body: true,
      audiencePlan: true,
      audienceGovernorate: true,
      recipients: true,
      createdAt: true,
      _count: { select: { deliveries: { where: { readAt: { not: null } } } } },
    },
  });
  const { page, nextCursor } = pageOf(rows, max, (last) =>
    encodeListCursor(SENT_KIND, last.createdAt, last.id)
  );
  return {
    broadcasts: page.map(({ _count, ...row }) => ({ ...row, reads: _count.deliveries })),
    nextCursor,
  };
}

/** The merchant's notices, newest first, and how many he has not opened. */
export async function merchantBroadcasts(
  merchantId: string,
  query: { cursor?: string; limit?: unknown }
) {
  const max = parseListLimit(query.limit, 50, 20);
  const cursor = decodeListCursor(INBOX_KIND, query.cursor);
  const at = cursor ? cursorDate(cursor) : null;
  const rows = await prisma.platformBroadcastRecipient.findMany({
    where: {
      merchantId,
      ...(cursor && at
        ? {
            OR: [{ createdAt: { lt: at } }, { createdAt: at, broadcastId: { lt: cursor.id } }],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { broadcastId: "desc" }],
    take: max + 1,
    select: {
      broadcastId: true,
      readAt: true,
      createdAt: true,
      broadcast: { select: { title: true, body: true } },
    },
  });
  const { page, nextCursor } = pageOf(rows, max, (last) =>
    encodeListCursor(INBOX_KIND, last.createdAt, last.broadcastId)
  );
  const unreadCount = await prisma.platformBroadcastRecipient.count({
    where: { merchantId, readAt: null },
  });
  return {
    broadcasts: page.map((row) => ({
      id: row.broadcastId,
      title: row.broadcast.title,
      body: row.broadcast.body,
      read: Boolean(row.readAt),
      createdAt: row.createdAt,
    })),
    unreadCount,
    nextCursor,
  };
}

export async function markBroadcastRead(merchantId: string, broadcastId: string) {
  const notFound = new HttpError(404, "BROADCAST_NOT_FOUND", "الإعلان غير موجود.");
  if (!isUuid(broadcastId)) throw notFound;
  const key = { broadcastId_merchantId: { broadcastId, merchantId } };
  const row = await prisma.platformBroadcastRecipient.findUnique({
    where: key,
    select: { readAt: true },
  });
  // A notice sent to someone else is «not found», never «not yours».
  if (!row) throw notFound;
  // The first reading is the one counted; opening it again changes nothing.
  if (!row.readAt)
    await prisma.platformBroadcastRecipient.update({ where: key, data: { readAt: new Date() } });
  return { read: true };
}
