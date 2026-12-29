/**
 * ق-563 — the order the platform answers its stores in. A conversation that waits for the platform
 * comes before one that does not; among them the larger plan first, and within a plan whoever has
 * waited longest. What does not wait follows, the latest first.
 *
 * A plan stands by its price, and everything from «باقة 85» up stands together: «المخصصة» with it,
 * whatever was agreed for it.
 */
import { Prisma } from "@prisma/client";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { decodeListCursor, encodeListCursor, pageOf } from "../../services/list-page.js";

const KIND = "platform-desk";
type Place = { id: string; turn: number; at: bigint };

/** The place a page ended at: its turn, then its moment. */
function placeOf(value: string) {
  const [, turn, at] = /^(-?\d{1,9}) (-?\d{1,15})$/.exec(value) ?? [];
  if (!turn || !at)
    throw new HttpError(
      400,
      "INVALID_CURSOR",
      "مؤشر الصفحة غير صالح — أعِد فتح القائمة من بدايتها."
    );
  return { turn: Number(turn), at: BigInt(at) };
}

export async function inDeskOrder(query: { status?: string; cursor?: string }, max: number) {
  const cursor = decodeListCursor(KIND, query.cursor);
  const from = cursor && placeOf(cursor.value);
  const beyond = from
    ? Prisma.sql`AND (turn, at, id) > (${from.turn}, ${from.at}, ${cursor.id}::uuid)`
    : Prisma.empty;
  const places = await dbForPlatformDesk().$queryRaw<Place[]>`
    SELECT id, turn, at FROM (
      SELECT t.id, t.status,
             CASE WHEN t.status <> 'waiting_platform' THEN 1
                  WHEN p.code = 'custom' THEN -top.price
                  ELSE -LEAST(COALESCE(p.monthly_price_iqd, 0), top.price) END AS turn,
             (extract(epoch FROM CASE WHEN t.status = 'waiting_platform'
                THEN COALESCE(t.waiting_since, t.created_at) ELSE t.last_message_at END) * 1000
              * CASE WHEN t.status = 'waiting_platform' THEN 1 ELSE -1 END)::bigint AS at
        FROM platform_threads t
        JOIN stores s ON s.id = t.store_id
        LEFT JOIN merchant_subscriptions held
               ON held.merchant_id = s.merchant_id AND held.status = 'active'
        LEFT JOIN plans p ON p.id = held.plan_id
       CROSS JOIN (SELECT monthly_price_iqd AS price FROM plans WHERE code = 'pro') top
    ) placed
    WHERE (${query.status ?? null}::text IS NULL OR status = ${query.status ?? null})
      ${beyond}
    ORDER BY turn, at, id
    LIMIT ${max + 1}`;
  const { page, nextCursor } = pageOf(places, max, (last) =>
    encodeListCursor(KIND, `${last.turn} ${last.at}`, last.id)
  );
  return { ids: page.map(({ id }) => id), nextCursor };
}
