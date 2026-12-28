/**
 * The POS review queues the owner works through: stock SHORTFALLS (a sale the
 * shelf could not cover) and PRICE DEVIATIONS (the till's prices read against
 * the catalog). Both are written by `ingestPosTicket` in the sale's own
 * transaction, never refusing it; listed and cleared here.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "./list-page.js";
import { dbForStore, dbForStoreWrite } from "../db/tenant-router.js";
import { livePrices } from "./live-price.js";

// ---------------------------------------------------------------- price deviations

/**
 * WHAT THE TILL CHARGED, BESIDE WHAT THE CATALOG SAYS.
 *
 * The till is trusted with its own prices — an offline sale rung at
 * yesterday's price is a real sale, and the server never re-prices it (see
 * `ingestPosTicket`). That trust had no one checking it: a cashier could ring a
 * line at 0, or discount a ticket to nothing, and keep the cash, and the order
 * recorded it faithfully where no screen ever compared it to anything.
 *
 * So every line whose unit price differs from the variant's catalog price is
 * written down, in either direction, and so is every ticket-level discount. The
 * catalog price is the one of the sale's own hour, a scheduled sale included
 * (ق-557). Recorded, never refused — the shortfall queue's rule, applied to
 * money. A deviation is a question for the owner, not an accusation: the
 * catalog may have changed after an offline sale was rung, and the screen says
 * so.
 *
 * `amountIqd` is the size of the gap. The money columns are INT4 and a line can
 * be sold at 0 against a catalog price × quantity past that ceiling, so it is
 * capped at the column's maximum rather than failing the sale.
 */
const INT4_MAX = 2_147_483_647;
type DeviationRow = {
  variantId: string | null;
  kind: "price_below_catalog" | "price_above_catalog" | "ticket_discount";
  quantity: number;
  soldUnitPriceIqd: number;
  catalogUnitPriceIqd: number;
  amountIqd: number;
};

function priceDeviationsFor(
  lines: { variantId: string; quantity: number; unitPriceIqd: number }[],
  catalogPrices: Map<string, number>,
  discountIqd: number,
  subtotalIqd: number
): DeviationRow[] {
  const rows: DeviationRow[] = [];
  for (const line of lines) {
    const catalog = catalogPrices.get(line.variantId);
    if (catalog === undefined || catalog === line.unitPriceIqd) continue;
    rows.push({
      variantId: line.variantId,
      kind: line.unitPriceIqd < catalog ? "price_below_catalog" : "price_above_catalog",
      quantity: line.quantity,
      soldUnitPriceIqd: line.unitPriceIqd,
      catalogUnitPriceIqd: catalog,
      amountIqd: Math.min(INT4_MAX, Math.abs(catalog - line.unitPriceIqd) * line.quantity),
    });
  }
  if (discountIqd > 0) {
    rows.push({
      variantId: null,
      kind: "ticket_discount",
      quantity: 1,
      soldUnitPriceIqd: subtotalIqd - discountIqd,
      catalogUnitPriceIqd: subtotalIqd,
      amountIqd: discountIqd,
    });
  }
  return rows;
}

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const PRICE_DEVIATIONS_KIND = "merchant.pos.price_deviations";

const DEVIATION_SELECT = {
  id: true,
  kind: true,
  quantity: true,
  soldUnitPriceIqd: true,
  catalogUnitPriceIqd: true,
  amountIqd: true,
  createdAt: true,
  variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
  ticket: {
    select: {
      order: {
        select: {
          orderNumber: true,
          soldAt: true,
          statusEvents: {
            select: { actorKind: true, actorId: true },
            orderBy: { createdAt: "asc" },
            take: 1,
          },
        },
      },
      device: { select: { label: true } },
    },
  },
} satisfies Prisma.PosPriceDeviationSelect;

async function staffNamesFor(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const staff = await prisma.staff.findMany({
    where: { id: { in: ids } },
    select: { id: true, displayName: true },
  });
  return new Map(staff.map((row) => [row.id, row.displayName]));
}

/** The open queue, newest first, with the sale each row came from. */
export async function listPosPriceDeviations(
  storeId: string,
  rawLimit?: unknown,
  rawCursor?: unknown
) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(PRICE_DEVIATIONS_KIND, rawCursor);
  const rows = await (
    await dbForStore(storeId)
  ).posPriceDeviation.findMany({
    where: { storeId, reviewedAt: null, ...keysetWhere("createdAt", "desc", cursor) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: DEVIATION_SELECT,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(PRICE_DEVIATIONS_KIND, last.createdAt, last.id)
  );
  // Who rang it: the actor on the sale's birth event. A name, not an id — the
  // owner reading this queue is asking «which of my people», and a staff row
  // keeps its name after the membership ends.
  const sellerOf = (row: (typeof page)[number]) => row.ticket.order?.statusEvents[0] ?? null;
  const staffIds = Array.from(
    new Set(
      page
        .map(sellerOf)
        .filter((seller) => seller?.actorKind === "staff" && seller.actorId)
        .map((seller) => seller!.actorId!)
    )
  );
  const staffNames = await staffNamesFor(staffIds);
  return {
    deviations: page.map((row) => ({
      id: row.id,
      kind: row.kind,
      quantity: row.quantity,
      soldUnitPriceIqd: row.soldUnitPriceIqd,
      catalogUnitPriceIqd: row.catalogUnitPriceIqd,
      amountIqd: row.amountIqd,
      createdAt: row.createdAt,
      productName: row.variant?.product.name ?? null,
      variantName: row.variant?.name ?? null,
      sku: row.variant?.sku ?? null,
      orderNumber: row.ticket.order?.orderNumber ?? null,
      soldAt: row.ticket.order?.soldAt ?? null,
      deviceLabel: row.ticket.device?.label ?? null,
      soldBy: (() => {
        const seller = sellerOf(row);
        if (!seller) return null;
        return {
          kind: seller.actorKind,
          name:
            seller.actorKind === "staff" ? (staffNames.get(seller.actorId ?? "") ?? null) : null,
        };
      })(),
    })),
    nextCursor,
  };
}

export async function reviewPosPriceDeviation(storeId: string, deviationId: string) {
  const result = await (
    await dbForStoreWrite(storeId)
  ).posPriceDeviation.updateMany({
    where: { id: deviationId, storeId, reviewedAt: null },
    data: { reviewedAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await (
      await dbForStore(storeId)
    ).posPriceDeviation.findFirst({
      where: { id: deviationId, storeId },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "RESOURCE_NOT_FOUND", "السجل غير موجود.");
  }
}

/** Written in the sale's own transaction (`ingestPosTicket`), never refusing it. */
export async function recordPriceDeviations(
  tx: Prisma.TransactionClient,
  sale: {
    storeId: string;
    ticket: { id: string };
    input: { lines: { variantId: string; quantity: number; unitPriceIqd: number }[] };
    variantById: Map<string, { priceIqd: number }>;
    order: { discountIqd: number; soldAt: Date | null };
  }
) {
  const { storeId, ticket, input, variantById, order } = sale;
  const ids = Array.from(variantById.keys());
  const live = await livePrices(tx, ids, order.soldAt ?? undefined);
  const catalogPrices = new Map(
    ids.map((id) => [id, live.get(id) ?? variantById.get(id)!.priceIqd] as const)
  );
  const subtotalIqd = input.lines.reduce((sum, line) => sum + line.unitPriceIqd * line.quantity, 0);
  const rows = priceDeviationsFor(input.lines, catalogPrices, order.discountIqd, subtotalIqd);
  await tx.posPriceDeviation.createMany({
    data: rows.map((row) => ({ ...row, storeId, posTicketId: ticket.id })),
  });
}

// ---------------------------------------------------------------- shortfalls

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const SHORTFALLS_KIND = "merchant.pos.shortfalls";

/**
 * D-18: capped at 200 unreviewed shortfalls with no page 2. A till that has
 * been oversold through a bad week buries its own oldest discrepancies —
 * which are the ones whose stock count is furthest from the truth.
 */
export async function listPosShortfalls(storeId: string, rawLimit?: unknown, rawCursor?: unknown) {
  const limit = parseListLimit(rawLimit);
  const cursor = await readListCursor(SHORTFALLS_KIND, rawCursor);
  const rows = await (
    await dbForStore(storeId)
  ).posTicketShortfall.findMany({
    where: { storeId, reviewedAt: null, ...keysetWhere("createdAt", "desc", cursor) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      id: true,
      soldQty: true,
      availableQty: true,
      shortfallQty: true,
      createdAt: true,
      variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
      ticket: { select: { order: { select: { orderNumber: true } } } },
    },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(SHORTFALLS_KIND, last.createdAt, last.id)
  );
  return { shortfalls: page, nextCursor };
}

export async function reviewPosShortfall(storeId: string, shortfallId: string) {
  const result = await (
    await dbForStoreWrite(storeId)
  ).posTicketShortfall.updateMany({
    where: { id: shortfallId, storeId, reviewedAt: null },
    data: { reviewedAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await (
      await dbForStore(storeId)
    ).posTicketShortfall.findFirst({
      where: { id: shortfallId, storeId },
      select: { id: true },
    });
    if (!exists) throw new HttpError(404, "RESOURCE_NOT_FOUND", "السجل غير موجود.");
  }
}
