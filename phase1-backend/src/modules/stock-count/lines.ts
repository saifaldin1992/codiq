/**
 * ق-534 — the lines of a count. What is counted is written with what Codiq held on the shelf at
 * that moment: the stock, less what orders already took out of the shop.
 */
import { Prisma } from "@prisma/client";
import type {
  CountDifference,
  CountLine,
  CountReason,
} from "../../../../shared/merchant/stock-count.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import type { CountLinesQuery } from "../../http/schemas/stock-count.schema.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { matchingProductIds } from "../../services/product-search.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { countView, holdOpenCount } from "./service.js";

const LINES = "merchant.inventory.count";
const DIFFERENCES = "merchant.inventory.count.differences";

const lineSelect = {
  id: true,
  place: true,
  counted: true,
  onShelf: true,
  reason: true,
  corrected: true,
  variant: {
    select: {
      ...{ id: true, name: true, sku: true },
      product: { select: { name: true, _count: { select: { variants: { where: LIVE } } } } },
    },
  },
} satisfies Prisma.StockCountLineSelect;
type Row = Prisma.StockCountLineGetPayload<{ select: typeof lineSelect }>;

const lineOf = ({ variant, counted }: Row): CountLine => ({
  variantId: variant.id,
  name: variant.product.name,
  option: variant.product._count.variants > 1 ? variant.name : null,
  sku: variant.sku,
  counted,
});
const differenceOf = (row: Row): CountDifference => ({
  ...lineOf(row),
  counted: row.counted!,
  onShelf: row.onShelf!,
  reason: row.reason as CountReason,
  corrected: row.corrected,
});

type Page = { limit?: unknown; cursor?: unknown };
type Asked = { storeId: string; kind: string; where: Prisma.StockCountLineWhereInput; page: Page };
async function pageOfLines({ storeId, kind, where, page: { limit: asked, cursor } }: Asked) {
  const db = await dbForStore(storeId);
  const limit = parseListLimit(asked);
  const after = await readListCursor(kind, cursor, {});
  const rows = await db.stockCountLine.findMany({
    where: { ...where, variant: LIVE, ...keysetWhere("place", "asc", after, "number") },
    select: lineSelect,
    orderBy: [{ place: "asc" }, { id: "asc" }],
    take: limit + 1,
  });
  return pageOf(rows, limit, (last) => encodeListCursor(kind, last.place, last.id));
}

export async function countLines(storeId: string, countId: string, query: CountLinesQuery) {
  await countView(storeId, countId);
  const products = await matchingProductIds(storeId, query.q);
  const code = { equals: query.q ?? "", mode: "insensitive" as const };
  const found = products && { OR: [{ productId: { in: products } }, { sku: code }] };
  const { page, nextCursor } = await pageOfLines({
    ...{ storeId, kind: LINES, page: query },
    where: {
      countId,
      ...(query.left === "true" ? { counted: null } : {}),
      ...(found ? { AND: { variant: found } } : {}),
    },
  });
  return { lines: page.map(lineOf), nextCursor };
}

export async function countDifferences(storeId: string, countId: string, page: Page) {
  await countView(storeId, countId);
  const db = await dbForStore(storeId);
  const same = { counted: { equals: db.stockCountLine.fields.onShelf } };
  const read = await pageOfLines({
    ...{ storeId, kind: DIFFERENCES, page },
    where: { countId, counted: { not: null }, NOT: same },
  });
  return { differences: read.page.map(differenceOf), nextCursor: read.nextCursor };
}

const notInIt = () => new HttpError(404, "RESOURCE_NOT_FOUND", "هذا المنتج ليس في هذا الجرد.");

/** `counted` null: he has not counted it after all. */
export async function writeCounted(
  storeId: string,
  { countId, variantId }: { countId: string; variantId: string },
  counted: number | null
) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    await holdOpenCount(tx, storeId, countId);
    const [held] = await tx.$queryRaw<{ on_shelf: number }[]>(Prisma.sql`
      SELECT GREATEST(0, v.stock_quantity - COALESCE((
               SELECT SUM(r.quantity) FROM inventory_reservations r
               JOIN store_orders o ON o.id = r.order_id
               WHERE r.variant_id = v.id AND r.status = 'active'
                 AND o.status IN ('out_for_delivery', 'returned')), 0))::int AS on_shelf
      FROM product_variants v
      WHERE v.id = ${variantId}::uuid AND v.store_id = ${storeId}::uuid AND v.deleted_at IS NULL
      FOR UPDATE OF v`);
    if (!held) throw notInIt();
    const { count } = await tx.stockCountLine.updateMany({
      where: { countId, variantId },
      data: { counted, onShelf: counted === null ? null : held.on_shelf, reason: "unknown" },
    });
    if (!count) throw notInIt();
  });
}

export async function writeReason(
  storeId: string,
  { countId, variantId }: { countId: string; variantId: string },
  reason: CountReason
) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    await holdOpenCount(tx, storeId, countId);
    const where = { countId, variantId, counted: { not: null } };
    const { count } = await tx.stockCountLine.updateMany({ where, data: { reason } });
    if (!count) throw notInIt();
  });
}

/** Every counted line, in order, a page at a time. */
export async function* everyCountedLine(storeId: string, countId: string) {
  const kind = `${LINES}.file`;
  let cursor: string | null | undefined;
  while (cursor !== null) {
    const where = { countId, counted: { not: null } };
    const read = await pageOfLines({ storeId, kind, where, page: { limit: 100, cursor } });
    yield* read.page.map(differenceOf);
    cursor = read.nextCursor;
  }
}
