/**
 * ق-523 — the till's day: what its drawer should hold, and closing it. The sums are of this
 * device's own sales and returns that no close has taken in yet, by when they reached the server.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { StoreActor } from "../../auth/staff-permissions.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { type CloseRow, dayReport } from "./day-report.js";
import type { TillDayClose } from "./schema.js";

type Tx = Prisma.TransactionClient;
type Sums = {
  salesCount: number;
  salesIqd: bigint;
  returnsCount: number;
  refundsIqd: bigint;
  piecesSold: number;
  piecesShort: number;
  piecesBack: number;
};

/** One device's sales and returns in one day: a closed one by its id, or the open one. */
async function daySums(tx: Tx, storeId: string, deviceId: string, closeId: string | null) {
  const mine = Prisma.sql`d.store_id = ${storeId}::uuid AND d.device_id = ${deviceId}::uuid
    AND d.day_close_id IS NOT DISTINCT FROM ${closeId}::uuid AND d.created_at >=
      (SELECT day_since FROM pos_devices WHERE id = ${deviceId}::uuid)`;
  const [sums] = await tx.$queryRaw<Sums[]>`
    WITH sold AS (
      SELECT d.id, d.order_id, o.total_iqd FROM pos_tickets d
        JOIN store_orders o ON o.id = d.order_id AND o.store_id = d.store_id
       WHERE ${mine} AND d.status = 'succeeded'),
    back AS (SELECT d.refund_iqd, d.shelved_qty FROM pos_returns d WHERE ${mine})
    SELECT
      (SELECT count(*)::int FROM sold) AS "salesCount",
      (SELECT coalesce(sum(total_iqd), 0)::bigint FROM sold) AS "salesIqd",
      (SELECT coalesce(sum(i.quantity), 0)::int
         FROM sold JOIN order_items i ON i.order_id = sold.order_id) AS "piecesSold",
      (SELECT coalesce(sum(s.shortfall_qty), 0)::int
         FROM sold JOIN pos_ticket_shortfalls s ON s.pos_ticket_id = sold.id) AS "piecesShort",
      (SELECT count(*)::int FROM back) AS "returnsCount",
      (SELECT coalesce(sum(refund_iqd), 0)::bigint FROM back) AS "refundsIqd",
      (SELECT coalesce(sum(shelved_qty), 0)::int FROM back) AS "piecesBack"`;
  return sums;
}

/** Where the open day starts: at the last close, with what was counted then. */
async function dayStart(tx: Tx, storeId: string, deviceId: string) {
  const device = await tx.posDevice.findFirst({
    where: { id: deviceId, storeId },
    select: { daySince: true },
  });
  if (!device) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الجهاز غير موجود في هذا المتجر.");
  const last = await tx.posDayClose.findFirst({
    where: { storeId, deviceId },
    orderBy: [{ closedAt: "desc" }, { id: "desc" }],
    select: { closedAt: true, countedIqd: true },
  });
  return { openedAt: last?.closedAt ?? device.daySince, openingIqd: last?.countedIqd ?? null };
}

/** `openingIqd` is null on a device never closed before: the cashier says what it began with. */
export async function openDay(storeId: string, deviceId: string) {
  const db = await dbForStore(storeId);
  const { openedAt, openingIqd } = await dayStart(db, storeId, deviceId);
  const sums = await daySums(db, storeId, deviceId, null);
  return {
    openedAt,
    openingIqd: openingIqd === null ? null : Number(openingIqd),
    ...{ ...sums, salesIqd: Number(sums.salesIqd), refundsIqd: Number(sums.refundsIqd) },
  };
}

const changed = () =>
  new HttpError(
    409,
    "DAY_CHANGED",
    "وصلت بيعات أو إرجاعات بعد أن قارنت، أو أُغلق اليوم من نافذة أخرى. قارن من جديد."
  );

/** Takes everything of the open day into `row`; what arrives later is the next day's. */
async function takeIn(tx: Tx, row: CloseRow) {
  const { id: dayCloseId, storeId, deviceId } = row;
  const { daySince } = await tx.posDevice.findFirstOrThrow({
    where: { id: deviceId, storeId },
    select: { daySince: true },
  });
  const open = { storeId, deviceId, dayCloseId: null, createdAt: { gte: daySince } };
  const data = { dayCloseId };
  await tx.posTicket.updateMany({ where: { ...open, status: "succeeded" }, data });
  await tx.posReturn.updateMany({ where: open, data });
  return daySums(tx, storeId, deviceId, dayCloseId);
}

async function closeOnce(tx: Tx, storeId: string, actor: StoreActor, wanted: TillDayClose) {
  const { closeId, deviceId, openingIqd, takenIqd, countedIqd, expectedIqd, reason } = wanted;
  // Two closes of one device wait for each other; a sale waits for neither.
  await tx.$queryRaw`SELECT 1 FROM pos_devices
    WHERE id = ${deviceId}::uuid AND store_id = ${storeId}::uuid FOR NO KEY UPDATE`;
  const before = await tx.posDayClose.findUnique({
    where: { storeId_closeId: { storeId, closeId } },
  });
  if (before) return { row: before, replayed: true };
  const start = await dayStart(tx, storeId, deviceId);
  if (start.openingIqd !== null && Number(start.openingIqd) !== openingIqd) throw changed();
  const different = countedIqd !== expectedIqd;
  if (different && !reason)
    throw new HttpError(422, "REASON_REQUIRED", "اكتب سبب الفرق ثم أغلق اليوم.");
  const row = await tx.posDayClose.create({
    data: {
      ...{ storeId, closeId, deviceId, openedAt: start.openedAt, openingIqd, takenIqd, countedIqd },
      // The sums come with the sales it takes in; until then it is a row nobody has seen.
      ...{ reason: reason || "—", actorKind: actor.kind, actorId: actor.id },
    },
  });
  const sums = await takeIn(tx, row);
  const due = openingIqd + Number(sums.salesIqd) - Number(sums.refundsIqd) - takenIqd;
  if (due !== expectedIqd) throw changed();
  const data = { ...sums, reason: different ? reason : null };
  return { row: await tx.posDayClose.update({ where: { id: row.id }, data }), replayed: false };
}

export async function closeDay(storeId: string, actor: StoreActor, wanted: TillDayClose) {
  const db = await dbForStoreWrite(storeId);
  const { row, replayed } = await db.$transaction((tx) => closeOnce(tx, storeId, actor, wanted));
  return { close: dayReport(row), replayed };
}
