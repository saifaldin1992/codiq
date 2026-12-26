/** ق-523 — closed days as the merchant reads them, and the days still open. */
import type { PosDayClose } from "@prisma/client";
import { dbForStore } from "../../db/tenant-router.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { actorName } from "./actor.js";

export type CloseRow = PosDayClose;
const KIND = "pos_day_closes";

export function dayReport(row: CloseRow) {
  const openingIqd = Number(row.openingIqd);
  const salesIqd = Number(row.salesIqd);
  const refundsIqd = Number(row.refundsIqd);
  const takenIqd = Number(row.takenIqd);
  const { openedAt, closedAt, salesCount, returnsCount, reason } = row;
  return {
    id: row.id,
    ...{ openedAt, closedAt, salesCount, returnsCount, reason },
    ...{ openingIqd, salesIqd, refundsIqd, takenIqd },
    expectedIqd: openingIqd + salesIqd - refundsIqd - takenIqd,
    countedIqd: Number(row.countedIqd),
    piecesSold: row.piecesSold,
    piecesShort: row.piecesShort,
    piecesBack: row.piecesBack,
  };
}

/** Newest first, each with its till and who closed it. */
export async function dayCloses(storeId: string, rawLimit?: unknown, rawCursor?: unknown) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(KIND, rawCursor);
  const db = await dbForStore(storeId);
  const rows = await db.posDayClose.findMany({
    where: { storeId, ...keysetWhere("closedAt", "desc", cursor) },
    orderBy: [{ closedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: { device: { select: { label: true } } },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(KIND, last.closedAt, last.id)
  );
  const people = new Map<string, string>();
  for (const { actorKind: kind, actorId: id } of page)
    if (!people.has(id)) people.set(id, await actorName({ kind, id }));
  const closes = page.map((row) => {
    return { ...dayReport(row), device: row.device.label, by: people.get(row.actorId) ?? "" };
  });
  return { closes, nextCursor };
}

/** The tills with sales or returns that no close has taken in yet. */
export async function openDays(storeId: string) {
  const db = await dbForStore(storeId);
  return db.$queryRaw<{ id: string; device: string; since: Date; salesCount: number }[]>`
    SELECT d.id, d.label AS device, min(t.created_at) AS since,
           count(*) FILTER (WHERE t.sale)::int AS "salesCount"
      FROM pos_devices d
      JOIN (SELECT device_id, created_at, true AS sale FROM pos_tickets
             WHERE store_id = ${storeId}::uuid AND day_close_id IS NULL AND status = 'succeeded'
            UNION ALL
            SELECT device_id, created_at, false FROM pos_returns
             WHERE store_id = ${storeId}::uuid AND day_close_id IS NULL) t
        ON t.device_id = d.id AND t.created_at >= d.day_since
     WHERE d.store_id = ${storeId}::uuid
     GROUP BY d.id, d.label
     ORDER BY d.label, d.id`;
}
