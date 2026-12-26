/**
 * Ideas study K-7 — what one product did, on one page:
 *
 *   - per live variant: units sold, the goods, and the goods profit — COMPLETED orders only, the
 *     same rule and the same columns as the store's profit report (ج-2): lines sold before a
 *     cost was entered are reported as uncosted revenue, never guessed. What it earned is told
 *     only to whoever may see costs (ق-532);
 *   - the rating shoppers see: hidden and withdrawn reviews are out;
 *   - the ten latest orders holding the product, every status, so the merchant can open them.
 *
 * Every figure is an aggregate or a fixed top-ten: nothing here grows with the store.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { BROUGHT_BACK, GOODS_SUMS, goodsProfit, type GoodsSums } from "../product-costs/service.js";

const RECENT_ORDERS = 10;

type VariantRow = GoodsSums & { variant_id: string | null; units: bigint };
type RecentRow = {
  id: string;
  order_number: string;
  status: string;
  created_at: Date;
  quantity: bigint;
};

function variantFigures(row: VariantRow | undefined, withCosts: boolean) {
  const { goodsIqd, ...costs } = goodsProfit(row);
  return { unitsSold: Number(row?.units ?? 0), goodsIqd, ...(withCosts ? costs : {}) };
}

const orderFigures = (row: RecentRow) => ({
  id: row.id,
  orderNumber: row.order_number,
  status: row.status,
  createdAt: row.created_at.toISOString(),
  quantity: Number(row.quantity),
});

export async function productInsights(storeId: string, productId: string, withCosts: boolean) {
  const db = await dbForStore(storeId);
  const variants = await db.productVariant.findMany({
    where: { storeId, productId, ...LIVE },
    select: { id: true, name: true, priceIqd: true },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  if (!variants.length)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  const [sold, rating, recent] = await Promise.all([
    db.$queryRaw<VariantRow[]>(Prisma.sql`
      SELECT oi.variant_id::text AS variant_id,
             COALESCE(SUM(oi.quantity - back.pieces), 0)::bigint AS units, ${GOODS_SUMS}
      FROM order_items oi
      JOIN store_orders o ON o.id = oi.order_id
      ${BROUGHT_BACK}
      WHERE o.store_id = ${storeId}::uuid
        AND o.status = 'completed'
        AND oi.product_id = ${productId}::uuid
      GROUP BY oi.variant_id
    `),
    db.productReview.aggregate({
      where: { storeId, productId, hiddenAt: null, withdrawnAt: null },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    db.$queryRaw<RecentRow[]>(Prisma.sql`
      SELECT o.id::text AS id, o.order_number, o.status::text AS status, o.created_at,
             SUM(oi.quantity)::bigint AS quantity
      FROM store_orders o
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.store_id = ${storeId}::uuid AND oi.product_id = ${productId}::uuid
      GROUP BY o.id
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT ${RECENT_ORDERS}
    `),
  ]);
  const average = rating._avg.rating;
  return {
    variants: variants.map((variant) => ({
      variantId: variant.id,
      name: variant.name,
      priceIqd: variant.priceIqd,
      ...variantFigures(
        sold.find((row) => row.variant_id === variant.id),
        withCosts
      ),
    })),
    rating: {
      average: average === null ? null : Math.round(average * 10) / 10,
      count: rating._count._all,
    },
    recentOrders: recent.map(orderFigures),
  };
}
