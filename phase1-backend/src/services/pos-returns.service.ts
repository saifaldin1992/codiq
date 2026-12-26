import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore } from "../db/tenant-router.js";
import { refundIqd } from "../../../shared/pos/refund.js";

/**
 * A POS SALE RETURNED IS STOCK BACK ON THE SHELF — at once, no inspection.
 *
 * The customer is standing at the counter with the goods; the cashier can see
 * them. So unlike a storefront return (refused at the door, inspected later),
 * the units go straight back — the owner's decision. A piece the cashier marks
 * damaged is recorded and stays off the shelf (ق-522).
 *
 * EXACTLY WHAT THE SALE TOOK, NOT WHAT IT SOLD. A sale that oversold the shelf
 * clamped at zero and recorded the gap as a shortfall; it decremented only
 * `soldQty − shortfallQty`. Giving back the full sold quantity would mint the
 * shortfall as stock nobody ever counted. The shortfall queue stays the ONE
 * place that gap is reconciled, so all the returns of a receipt together give
 * back no more than the sale's own decrement.
 *
 * A variant in the trash bin is refused, the inspection queue's rule
 * (`return-inspection.service.ts`): restoring onto a trashed variant is restoring
 * onto a row soft-delete owns. The merchant restores it first, then returns.
 *
 * Every writer holds the order's row first (`lockPosSale`, or the transition's own
 * update), so two tills never return the same piece.
 */
type Tx = Prisma.TransactionClient;
type ReturnedPiece = { itemId: string; quantity: number; damaged: boolean };
type ReturnActor = { kind: string; id: string };

const SALE = {
  id: true,
  orderNumber: true,
  source: true,
  status: true,
  version: true,
  soldAt: true,
  totalIqd: true,
  discountIqd: true,
  items: {
    select: {
      ...{ id: true, productId: true, variantId: true, productName: true, variantName: true },
      ...{ quantity: true, unitPriceIqd: true },
      posReturnLines: { select: { quantity: true, damaged: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
  posReturns: { select: { refundIqd: true } },
  posTickets: { select: { shortfalls: { select: { variantId: true, shortfallQty: true } } } },
} satisfies Prisma.StoreOrderSelect;

type SaleRow = Prisma.StoreOrderGetPayload<{ select: typeof SALE }>;

/** A counter sale with what came back of it so far. */
function readSale({ items, posReturns, posTickets, ...order }: SaleRow) {
  const lines = items.map(({ posReturnLines, ...item }) => {
    const count = (rows: typeof posReturnLines) => rows.reduce((sum, row) => sum + row.quantity, 0);
    const returned = count(posReturnLines);
    return { ...item, returned, sound: count(posReturnLines.filter((row) => !row.damaged)) };
  });
  const refundedIqd = posReturns.reduce((sum, row) => sum + row.refundIqd, 0);
  const shortfalls = posTickets.flatMap((ticket) => ticket.shortfalls);
  return { ...order, lines, refundedIqd, shortfalls };
}
export type PosSale = ReturnType<typeof readSale>;

export async function posSales(
  tx: Pick<Tx, "storeOrder">,
  storeId: string,
  where: Prisma.StoreOrderWhereInput,
  take: number
): Promise<PosSale[]> {
  const rows = await tx.storeOrder.findMany({
    where: { ...where, storeId, source: "pos" },
    orderBy: [{ soldAt: "desc" }, { id: "desc" }],
    take,
    select: SALE,
  });
  return rows.map(readSale);
}

export async function lockPosSale(tx: Tx, storeId: string, orderId: string) {
  await tx.$queryRaw`
    SELECT 1 FROM store_orders
     WHERE id = ${orderId}::uuid AND store_id = ${storeId}::uuid FOR UPDATE`;
  const [sale] = await posSales(tx, storeId, { id: orderId }, 1);
  return sale;
}

/** What each variant's shelf gets for `pieces`, on top of what earlier returns gave it. */
function forTheShelf(sale: PosSale, pieces: ReturnedPiece[]) {
  const shelf = new Map<string, { productId: string; took: number; had: number; now: number }>();
  for (const line of sale.lines) {
    if (!line.variantId || !line.productId) continue;
    const entry = shelf.get(line.variantId) ?? {
      productId: line.productId,
      took: 0,
      had: 0,
      now: 0,
    };
    entry.took += line.quantity;
    entry.had += line.sound;
    for (const piece of pieces)
      if (piece.itemId === line.id && !piece.damaged) entry.now += piece.quantity;
    shelf.set(line.variantId, entry);
  }
  for (const { variantId, shortfallQty } of sale.shortfalls) {
    const entry = shelf.get(variantId);
    if (entry) entry.took -= shortfallQty;
  }
  // Sorted, the lock order every other stock writer uses.
  return Array.from(shelf, ([variantId, { productId, took, had, now }]) => {
    return { variantId, productId, quantity: Math.min(had + now, took) - Math.min(had, took) };
  })
    .filter((entry) => entry.quantity > 0)
    .sort((a, b) => (a.variantId < b.variantId ? -1 : 1));
}

async function backToShelf(tx: Tx, storeId: string, sale: PosSale, pieces: ReturnedPiece[]) {
  const shelf = forTheShelf(sale, pieces);
  for (const { variantId, productId, quantity } of shelf) {
    const restored = await tx.productVariant.updateMany({
      where: { id: variantId, storeId, deletedAt: null },
      data: { stockQuantity: { increment: quantity } },
    });
    if (restored.count !== 1)
      throw new HttpError(
        409,
        "VARIANT_TRASHED",
        "أحد أصناف هذه البيعة في سلة المحذوفات — استرجعه أولاً ثم أرجِع البيعة."
      );
    await tx.inventoryMovement.create({
      data: { storeId, productId, variantId, delta: quantity, reason: "pos_returned_restored" },
    });
  }
  return shelf.reduce((sum, entry) => sum + entry.quantity, 0);
}

/** What the customer is owed for `pieces`, on top of what they already got. */
export function owedFor(sale: PosSale, pieces: ReturnedPiece[]) {
  const now = (id: string) =>
    pieces.reduce((sum, piece) => sum + (piece.itemId === id ? piece.quantity : 0), 0);
  const lines = sale.lines.map((line) => ({ ...line, back: line.returned + now(line.id) }));
  return {
    refund: refundIqd({ totalIqd: sale.totalIqd, refundedIqd: sale.refundedIqd, lines }),
    tooMany: lines.some((line) => line.back > line.quantity),
    whole: lines.every((line) => line.back === line.quantity),
  };
}

type Coming = {
  returnId: string;
  deviceId: string | null;
  reason: string;
  refund: number;
  actor: ReturnActor;
  pieces: ReturnedPiece[];
};

/** Writes one return of a locked sale: the row, its pieces, and the shelf. */
export async function recordPosReturn(tx: Tx, storeId: string, sale: PosSale, coming: Coming) {
  const { returnId, deviceId, reason, refund, actor, pieces } = coming;
  const shelvedQty = await backToShelf(tx, storeId, sale, pieces);
  const row = await tx.posReturn.create({
    data: {
      shelvedQty,
      ...{ storeId, returnId, orderId: sale.id, deviceId, reason, refundIqd: refund },
      ...{ actorKind: actor.kind, actorId: actor.id },
    },
  });
  await tx.posReturnLine.createMany({
    data: pieces.map(({ itemId, quantity, damaged }) => {
      return { storeId, posReturnId: row.id, orderItemId: itemId, quantity, damaged };
    }),
  });
  return row;
}

/**
 * The orders page moved the sale to «مُرجَع»: whatever had not come back at a till comes back now,
 * sound. Called inside the transition's own transaction, which already holds the order's row;
 * `returned` is terminal, so it runs once per order.
 */
export async function restockPosReturn(
  tx: Tx,
  storeId: string,
  orderId: string,
  actor: ReturnActor,
  reasonCode: string | null
) {
  const [sale] = await posSales(tx, storeId, { id: orderId }, 1);
  const pieces = (sale?.lines ?? [])
    .map((line) => ({ itemId: line.id, quantity: line.quantity - line.returned, damaged: false }))
    .filter((piece) => piece.quantity > 0);
  if (!sale || !pieces.length) return;
  const { refund } = owedFor(sale, pieces);
  const reason = reasonCode ?? "other";
  const coming = {
    returnId: randomUUID(),
    deviceId: null,
    reason,
    refund,
    actor,
    pieces,
  };
  await recordPosReturn(tx, storeId, sale, coming);
}

/** Given back for pieces of sales that stand, by when each sale was made. */
export async function refundsOfStandingSales(storeId: string, soldAt: { gte: Date; lte: Date }) {
  const db = await dbForStore(storeId);
  const { _sum } = await db.posReturn.aggregate({
    where: { storeId, order: { soldAt, status: "completed" } },
    _sum: { refundIqd: true },
  });
  return _sum.refundIqd ?? 0;
}
