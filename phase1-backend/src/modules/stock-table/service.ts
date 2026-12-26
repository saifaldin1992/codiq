/**
 * ق-533 — the stock as lines, one for each size: on hand, reserved by orders that neither
 * completed nor were cancelled, and what is left to sell. A page is a number of PRODUCTS, so the
 * sizes of one product are never split between two.
 */
import { Prisma } from "@prisma/client";
import type { StockLine } from "../../../../shared/merchant/stock-line.js";
import { dbForStore } from "../../db/tenant-router.js";
import type { StockTableQuery } from "../../http/schemas/stock-table.schema.js";
import {
  cursorDate,
  encodeListCursor,
  type ListCursor,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { writeXlsx } from "../../services/product-sheet/write-xlsx.js";
import { containsWords } from "../../services/search/contains.js";

const KIND = "merchant.inventory.table";
/** A size with this many left or fewer is nearly out, whatever alert its merchant set. */
const FEW = 3;

type Read = StockLine & { createdAt: Date };

const SHOWN = {
  all: Prisma.sql`TRUE`,
  low: Prisma.sql`available > 0 AND available <= GREATEST(threshold, ${FEW}::int)`,
  out: Prisma.sql`available <= 0`,
} satisfies Record<StockTableQuery["show"], Prisma.Sql>;

const after = (cursor?: ListCursor) =>
  cursor
    ? Prisma.sql`AND (p.created_at, p.id) < (${cursorDate(cursor)}, ${cursor.id}::uuid)`
    : Prisma.empty;

const named = (q?: string) =>
  q
    ? Prisma.sql`AND ${containsWords(Prisma.sql`concat_ws(' ', p.name, v.name, v.sku, p.sku)`, q)}`
    : Prisma.empty;

/** The lines of the next `take` products. */
async function readLines(
  storeId: string,
  { q, show }: Pick<StockTableQuery, "q" | "show">,
  page: { cursor?: ListCursor; take: number }
) {
  const db = await dbForStore(storeId);
  return db.$queryRaw<Read[]>(Prisma.sql`
    WITH every_line AS (
      SELECT v.id, v.product_id, p.name, v.name AS option, v.sku, v.position, p.created_at,
             v.stock_quantity, COALESCE(held.pieces, 0)::int AS reserved,
             (v.stock_quantity - COALESCE(held.pieces, 0))::int AS available,
             v.low_stock_threshold AS threshold,
             COALESCE(p.digital_kind = 'codes', false) AS by_codes
      FROM products p
      JOIN product_variants v ON v.product_id = p.id AND v.deleted_at IS NULL
      LEFT JOIN LATERAL (
        SELECT SUM(r.quantity) AS pieces FROM inventory_reservations r
        WHERE r.variant_id = v.id AND r.status = 'active'
      ) held ON true
      WHERE p.store_id = ${storeId}::uuid AND p.deleted_at IS NULL ${after(page.cursor)} ${named(q)}
    ), kept AS (
      SELECT *, dense_rank() OVER (ORDER BY created_at DESC, product_id DESC) AS nth
      FROM every_line WHERE ${SHOWN[show]}
    )
    SELECT k.id::text AS "variantId", k.product_id::text AS "productId", k.name, k.sku,
           CASE WHEN (SELECT count(*) FROM product_variants o
                      WHERE o.product_id = k.product_id AND o.deleted_at IS NULL) > 1
                THEN k.option END AS option,
           k.stock_quantity AS "stockQuantity", k.reserved, k.available,
           k.by_codes AS "byCodes", k.created_at AS "createdAt"
    FROM kept k WHERE k.nth <= ${page.take}
    ORDER BY k.created_at DESC, k.product_id DESC, k.position, k.id`);
}

const line = ({ createdAt: _at, ...row }: Read): StockLine => row;

export async function stockTable(storeId: string, query: StockTableQuery) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor(KIND, query.cursor, {});
  const read = await readLines(storeId, query, { cursor, take: limit + 1 });
  const products = Array.from(new Set(read.map((row) => row.productId)));
  const more = products.length > limit;
  const rows = more ? read.filter((row) => row.productId !== products[limit]) : read;
  const last = rows.at(-1);
  return {
    lines: rows.map(line),
    nextCursor: more && last ? encodeListCursor(KIND, last.createdAt, last.productId) : null,
  };
}

const HEADS = ["المنتج", "القياس واللون", "الرمز", "الموجود", "المحجوز", "المتاح"];
const SHEET = { name: "المخزون", widths: [30, 22, 18, 10, 10, 10] };
const PRODUCTS_AT_ONCE = 500;

/** Every line of the store, whatever the screen shows. */
export const writeStockFile = (storeId: string, path: string) =>
  writeXlsx(path, SHEET, async (row) => {
    await row(HEADS);
    let cursor: ListCursor | undefined;
    for (;;) {
      const read = await readLines(storeId, { show: "all" }, { cursor, take: PRODUCTS_AT_ONCE });
      for (const one of read)
        await row([
          ...[one.name, one.option ?? "", one.sku],
          ...[one.stockQuantity, one.reserved, one.available],
        ]);
      const last = read.at(-1);
      if (!last || new Set(read.map((one) => one.productId)).size < PRODUCTS_AT_ONCE) return;
      cursor = { value: last.createdAt.toISOString(), id: last.productId };
    }
  });
