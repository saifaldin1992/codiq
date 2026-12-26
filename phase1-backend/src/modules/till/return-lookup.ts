/**
 * ق-522 — the receipt a customer brings back: by the number on it however it is typed, by a scan of
 * its barcode, or from the last sales for the one who lost it. And, for an order's own page, what
 * already came back of it.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { type PosSale, posSales } from "../../services/pos-returns.service.js";
import { actorName } from "./actor.js";

const LAST_SALES = 10;
/** One number can be on two receipts, when two computers sold under one device's name. */
const SAME_NUMBER = 5;

function onScreen(sale: PosSale) {
  const lines = sale.lines.map((line) => ({
    itemId: line.id,
    name: line.productName,
    variantName: line.variantName,
    quantity: line.quantity,
    returned: line.returned,
    unitPriceIqd: line.unitPriceIqd,
  }));
  return {
    orderId: sale.id,
    number: sale.orderNumber,
    soldAt: sale.soldAt,
    totalIqd: sale.totalIqd,
    discountIqd: sale.discountIqd,
    refundedIqd: sale.refundedIqd,
    pieces: lines.reduce((sum, line) => sum + line.quantity, 0),
    closed: sale.status !== "completed",
    lines,
  };
}

/** «POS-K7M2-1042», «K7M2-1042» or «1042»: the device, when it is named, and its count. */
function readNumber(typed: string) {
  const parts = typed.replace(/^POS-/, "").split("-");
  const count = parts.pop() ?? "";
  const known = parts.length < 2 && /^\d{1,9}$/.test(count);
  return known ? { count: Number(count), deviceShort: parts[0] } : null;
}

export async function salesOfNumber(storeId: string, number: string) {
  const db = await dbForStore(storeId);
  const typed = number.toUpperCase();
  const exact = { orderNumber: { in: [typed, `POS-${typed}`] } };
  const read = readNumber(typed);
  if (!read) return (await posSales(db, storeId, exact, SAME_NUMBER)).map(onScreen);
  const devices = await db.posDevice.findMany({
    where: { storeId, deviceShort: read.deviceShort },
    select: { id: true },
  });
  const deviceId = { in: devices.map((device) => device.id) };
  const tickets = { some: { storeId, deviceId, receiptNumber: read.count } };
  const where = { OR: [exact, { posTickets: tickets }] };
  return (await posSales(db, storeId, where, SAME_NUMBER)).map(onScreen);
}

export async function lastSales(storeId: string) {
  const db = await dbForStore(storeId);
  return (await posSales(db, storeId, {}, LAST_SALES)).map(onScreen);
}

export async function returnsOfOrder(storeId: string, orderId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.posReturn.findMany({
    where: { storeId, orderId },
    orderBy: { createdAt: "desc" },
    include: {
      device: { select: { label: true } },
      lines: { include: { orderItem: { select: { productName: true, variantName: true } } } },
    },
  });
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      at: row.createdAt,
      reason: row.reason,
      refundIqd: row.refundIqd,
      device: row.device?.label ?? null,
      by: row.actorId ? await actorName({ kind: row.actorKind, id: row.actorId }) : "",
      lines: row.lines.map(({ quantity, damaged, orderItem }) => {
        return {
          quantity,
          damaged,
          name: orderItem.productName,
          variantName: orderItem.variantName,
        };
      }),
    }))
  );
}
