/**
 * ق-532 — the products as rows: price, pieces, and what each costs. A price change is all of the
 * list or none of it, under a lock on every option it names.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import type { PriceChange } from "../../http/schemas/price-table.schema.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { matchingProductIds } from "../../services/product-search.js";
import { LIVE } from "../../services/soft-delete/constants.js";

const KIND = "merchant.catalog.price-table";
type Filter = { q?: string; categoryId?: string; limit?: unknown; cursor?: unknown };

const rowSelect = {
  id: true,
  name: true,
  sku: true,
  isActive: true,
  compareAtPriceIqd: true,
  createdAt: true,
  category: { select: { name: true } },
  variants: {
    where: LIVE,
    orderBy: [{ isDefault: "desc" }, { position: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      priceIqd: true,
      stockQuantity: true,
      costs: { select: { costIqd: true } },
    },
  },
} satisfies Prisma.ProductSelect;
type Row = Prisma.ProductGetPayload<{ select: typeof rowSelect }>;

const payload = ({ createdAt: _at, category, variants, ...row }: Row, withCosts: boolean) => ({
  ...row,
  category: category?.name ?? null,
  stockQuantity: variants.reduce((sum, variant) => sum + variant.stockQuantity, 0),
  variants: variants.map(({ id, name, priceIqd, costs }) => ({
    id,
    name,
    priceIqd,
    ...(withCosts ? { costIqd: costs[0]?.costIqd ?? null } : {}),
  })),
});

export async function priceTable(storeId: string, filter: Filter, withCosts: boolean) {
  const db = await dbForStore(storeId);
  const limit = parseListLimit(filter.limit);
  const cursor = await readListCursor(KIND, filter.cursor, {});
  const matched = await matchingProductIds(storeId, filter.q);
  const rows = await db.product.findMany({
    where: {
      storeId,
      ...LIVE,
      ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
      ...(matched ? { id: { in: matched } } : {}),
      ...keysetWhere("createdAt", "desc", cursor),
    },
    select: rowSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(KIND, last.createdAt, last.id)
  );
  return { products: page.map((row) => payload(row, withCosts)), nextCursor };
}

type Held = {
  id: string;
  product_id: string;
  name: string;
  price_iqd: number;
  is_default: boolean;
};

/** Every option named is this store's, of the product it is named under, at the price seen. */
function refuseStrangers(changes: PriceChange[], held: Map<string, Held>) {
  for (const { productId, variants, compareAtPriceIqd } of changes) {
    const main = variants.find((line) => held.get(line.variantId)?.is_default);
    if (compareAtPriceIqd !== null && (!main || compareAtPriceIqd <= main.toIqd))
      throw new HttpError(422, "VALIDATION_FAILED", "السعر قبل الخصم يجب أن يكون أعلى من السعر.");
    for (const { variantId, wasIqd } of variants) {
      const row = held.get(variantId);
      if (!row || row.product_id !== productId)
        throw new HttpError(404, "RESOURCE_NOT_FOUND", "أحد المنتجات ليس في متجرك. حدّث الجدول.");
      if (row.price_iqd !== wasIqd)
        throw new HttpError(
          409,
          "PRICE_CHANGED_SINCE",
          `تغيّر سعر «${row.name}» منذ فتحت الجدول. حدّثه ثم أعد التعديل.`
        );
    }
  }
}

export async function changePrices(storeId: string, changes: PriceChange[]) {
  const lines = changes.flatMap((change) => change.variants);
  const ids = lines.map((line) => line.variantId);
  const products = changes.map((change) => change.productId);
  if (new Set(ids).size !== ids.length || new Set(products).size !== products.length)
    throw new HttpError(422, "DUPLICATE_VARIANT", "ذُكر المنتج نفسه أكثر من مرة.");
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Held[]>(Prisma.sql`
      SELECT v.id::text, v.product_id::text, p.name, v.price_iqd, v.is_default
      FROM product_variants v JOIN products p ON p.id = v.product_id
      WHERE v.store_id = ${storeId}::uuid AND v.id = ANY(${ids}::uuid[])
        AND v.deleted_at IS NULL AND p.deleted_at IS NULL
      ORDER BY v.id FOR UPDATE OF v`);
    refuseStrangers(changes, new Map(rows.map((row) => [row.id, row])));
    // The crossed-out price goes first and comes back last: it must stay above the price.
    await tx.product.updateMany({
      where: { storeId, id: { in: products } },
      data: { compareAtPriceIqd: null },
    });
    await tx.$executeRaw(Prisma.sql`
      UPDATE product_variants v SET price_iqd = n.price, updated_at = now()
      FROM unnest(${ids}::uuid[], ${lines.map((line) => line.toIqd)}::int[]) AS n(id, price)
      WHERE v.id = n.id AND v.store_id = ${storeId}::uuid AND v.deleted_at IS NULL`);
    // The product's own price is its default option's.
    await tx.$executeRaw(Prisma.sql`
      UPDATE products p SET price_iqd = v.price_iqd, updated_at = now()
      FROM product_variants v
      WHERE p.id = ANY(${products}::uuid[]) AND p.store_id = ${storeId}::uuid
        AND v.product_id = p.id AND v.is_default AND v.deleted_at IS NULL`);
    for (const { productId, compareAtPriceIqd } of changes)
      if (compareAtPriceIqd !== null)
        await tx.product.update({ where: { id: productId }, data: { compareAtPriceIqd } });
  });
  return { products: products.length };
}
