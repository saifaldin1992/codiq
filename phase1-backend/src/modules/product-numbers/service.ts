/**
 * ق-537 — how many are left, and how many were sold.
 *
 * Left: what the stock table calls left to sell (on hand less what orders hold), told only when it
 * is few by that table's own rule; the rest of the stock is never told to a shopper. A pre-order
 * and a file have no count to run out.
 * Sold: the number on the product's own page for the merchant: completed orders, at the store and
 * at the till, less what was brought back. A cancelled order was never one of them.
 */
import { Prisma } from "@prisma/client";
import { FEW_LEFT } from "../../../../shared/merchant/stock-line.js";
import type { ProductNumbers } from "../../../../shared/storefront/product-numbers.js";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { UUID_PATTERN } from "../../services/keyset-cursor.js";
import { BROUGHT_BACK } from "../product-costs/service.js";

const MOST_IDS = 100;

function askedIds(raw: unknown) {
  const ids = typeof raw === "string" ? Array.from(new Set(raw.split(","))) : [];
  if (!ids.length || ids.length > MOST_IDS || !ids.every((id) => UUID_PATTERN.test(id)))
    throw new HttpError(400, "INVALID_PRODUCT_FILTER", "قائمة المنتجات المطلوبة غير صالحة.");
  return ids;
}

type Shelf = { id: string; product_id: string; available: number; threshold: number };
type Sold = { product_id: string; pieces: bigint };
type Db = Awaited<ReturnType<typeof dbForStore>>;
const uuids = (ids: string[]) => Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));

const readShelves = (db: Db, storeId: string, ids: string[]) =>
  db.$queryRaw<Shelf[]>(Prisma.sql`
    SELECT v.id::text AS id, v.product_id::text AS product_id,
           GREATEST(v.stock_quantity - COALESCE(held.pieces, 0), 0)::int AS available,
           GREATEST(v.low_stock_threshold, ${FEW_LEFT}::int) AS threshold
    FROM products p
    JOIN product_variants v ON v.product_id = p.id AND v.is_active AND v.deleted_at IS NULL
    LEFT JOIN LATERAL (
      SELECT SUM(r.quantity) AS pieces FROM inventory_reservations r
      WHERE r.variant_id = v.id AND r.status = 'active'
    ) held ON true
    WHERE p.store_id = ${storeId}::uuid AND p.id IN (${uuids(ids)})
      AND p.is_active AND p.deleted_at IS NULL AND NOT p.is_preorder
      AND COALESCE(p.digital_kind, 'codes') = 'codes'`);

const readSold = (db: Db, storeId: string, ids: string[]) =>
  db.$queryRaw<Sold[]>(Prisma.sql`
    SELECT oi.product_id::text AS product_id, SUM(oi.quantity - back.pieces)::bigint AS pieces
    FROM products p
    JOIN order_items oi ON oi.product_id = p.id
    JOIN store_orders o ON o.id = oi.order_id AND o.status = 'completed'
    ${BROUGHT_BACK}
    WHERE p.store_id = ${storeId}::uuid AND p.id IN (${uuids(ids)})
      AND p.is_active AND p.deleted_at IS NULL
    GROUP BY oi.product_id`);

const few = (available: number, threshold: number) =>
  available > 0 && available <= threshold ? available : null;

function leftOf(shelves: Shelf[]) {
  const all = shelves.reduce((sum, shelf) => sum + shelf.available, 0);
  return few(all, Math.max(0, ...shelves.map((shelf) => shelf.threshold)));
}

export async function productNumbers(storeId: string, rawIds: unknown): Promise<ProductNumbers[]> {
  const ids = askedIds(rawIds);
  const db = await dbForStore(storeId);
  const shows = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { showStockLeft: true, showSoldCount: true },
  });
  const [shelves, sold] = await Promise.all([
    shows.showStockLeft ? readShelves(db, storeId, ids) : [],
    shows.showSoldCount ? readSold(db, storeId, ids) : [],
  ]);
  const pieces = new Map(sold.map((row) => [row.product_id, Number(row.pieces)]));
  return ids.map((id) => {
    const its = shelves.filter((shelf) => shelf.product_id === id);
    return {
      id,
      left: leftOf(its),
      sold: pieces.get(id) || null,
      options: its.map((shelf) => ({ id: shelf.id, left: few(shelf.available, shelf.threshold) })),
    };
  });
}
