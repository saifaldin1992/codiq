/**
 * Ideas study ج-2 — what each variant costs the merchant, and the approximate profit on what he
 * sold.
 *
 * THE COST IS PRIVATE. It lives in `variant_costs`, a table no catalog, storefront, market or
 * export query reads; only these functions do. A line sold copies the cost of its variant at
 * that moment (`order_items.unit_cost_iqd`, filled by a trigger), so editing a cost never
 * rewrites last month's profit.
 *
 * THE PROFIT IS «GOODS PROFIT», AND SAYS SO. Completed orders only (a cancelled, rejected or
 * returned order earned nothing), per channel — online orders and counter (POS) sales apart, as
 * every other report keeps them. For each: the goods sold (line totals), what the costed lines
 * cost, and the difference — before discounts, delivery and commission, which belong to the
 * order rather than to a line. Lines sold before the merchant entered a cost are NOT guessed:
 * their revenue is reported as uncosted, so the merchant sees how much of the figure is real.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { LIVE } from "../../services/soft-delete/constants.js";
import { parseRange } from "../../services/analytics.service.js";

/** The variants of one product, each with its price and (if entered) its cost. */
export async function variantCosts(storeId: string, productId: string) {
  const db = await dbForStore(storeId);
  const variants = await db.productVariant.findMany({
    where: { storeId, productId, ...LIVE },
    select: {
      id: true,
      name: true,
      sku: true,
      priceIqd: true,
      isDefault: true,
      costs: { select: { costIqd: true } },
    },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  if (!variants.length)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "المنتج غير موجود في هذا المتجر.");
  return variants.map(({ costs, ...variant }) => ({
    variantId: variant.id,
    name: variant.name,
    sku: variant.sku,
    isDefault: variant.isDefault,
    priceIqd: variant.priceIqd,
    costIqd: costs[0]?.costIqd ?? null,
  }));
}

/**
 * Sets (or, with `null`, clears) the cost of some of a product's variants. Every variant named
 * must be a live variant of THIS product in THIS store — one stranger refuses the whole request.
 */
export async function setVariantCosts(
  storeId: string,
  productId: string,
  costs: Array<{ variantId: string; costIqd: number | null }>
) {
  const db = await dbForStoreWrite(storeId);
  const ids = Array.from(new Set(costs.map((cost) => cost.variantId)));
  if (ids.length !== costs.length)
    throw new HttpError(422, "DUPLICATE_VARIANT", "ذُكر الخيار نفسه أكثر من مرّة.");
  const owned = await db.productVariant.count({
    where: { storeId, productId, id: { in: ids }, ...LIVE },
  });
  if (owned !== ids.length)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "الخيار غير موجود في هذا المنتج.");
  await db.$transaction(
    costs.map(({ variantId, costIqd }) =>
      costIqd === null
        ? db.variantCost.deleteMany({ where: { storeId, variantId } })
        : db.variantCost.upsert({
            where: { variantId },
            create: { variantId, storeId, costIqd },
            update: { costIqd, updatedAt: new Date() },
          })
    )
  );
  return variantCosts(storeId, productId);
}

/** ق-522: the pieces of `order_items oi` brought back to the till; they earned nothing. */
export const BROUGHT_BACK = Prisma.sql`
  LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(quantity), 0)::bigint AS pieces
    FROM pos_return_lines WHERE order_item_id = oi.id
  ) back ON true`;

/** The three goods sums over `order_items oi` and its `back`, shared with one product (K-7). */
export const GOODS_SUMS = Prisma.sql`
  COALESCE(SUM(oi.line_total_iqd - back.pieces * oi.unit_price_iqd), 0)::bigint AS goods_iqd,
  COALESCE(SUM(oi.line_total_iqd - back.pieces * oi.unit_price_iqd)
    FILTER (WHERE oi.unit_cost_iqd IS NOT NULL), 0)::bigint AS costed_goods_iqd,
  COALESCE(SUM((oi.quantity - back.pieces) * oi.unit_cost_iqd), 0)::bigint AS cost_iqd`;
export type GoodsSums = { goods_iqd: bigint; costed_goods_iqd: bigint; cost_iqd: bigint };

/** The sums as figures: the uncosted revenue apart, the profit on the costed part only. */
export function goodsProfit(row: GoodsSums | undefined) {
  const goodsIqd = Number(row?.goods_iqd ?? 0);
  const costedGoodsIqd = Number(row?.costed_goods_iqd ?? 0);
  const costIqd = Number(row?.cost_iqd ?? 0);
  return {
    goodsIqd,
    costedGoodsIqd,
    uncostedGoodsIqd: goodsIqd - costedGoodsIqd,
    costIqd,
    profitIqd: costedGoodsIqd - costIqd,
  };
}

type ChannelRow = GoodsSums & { channel: "online" | "pos" };

/** Goods profit over completed orders in the window, online and counter apart. */
export async function profitReport(storeId: string, query: Record<string, unknown>) {
  const { from, to } = parseRange(query);
  const db = await dbForStore(storeId);
  // The POS axis is the sale time (soldAt), every other order's is created_at — the same two
  // clocks analyticsSummary reads, so the two reports agree on what «this week» holds.
  const rows = await db.$queryRaw<ChannelRow[]>(Prisma.sql`
    SELECT CASE WHEN o.source = 'pos' THEN 'pos' ELSE 'online' END AS channel, ${GOODS_SUMS}
    FROM order_items oi
    JOIN store_orders o ON o.id = oi.order_id
    ${BROUGHT_BACK}
    WHERE o.store_id = ${storeId}::uuid
      AND o.status = 'completed'
      AND ((o.source <> 'pos' AND o.created_at BETWEEN ${from} AND ${to})
        OR (o.source = 'pos' AND o.sold_at BETWEEN ${from} AND ${to}))
    GROUP BY 1
  `);
  const channel = (name: ChannelRow["channel"]) =>
    goodsProfit(rows.find((candidate) => candidate.channel === name));
  return { period: { from, to }, online: channel("online"), pos: channel("pos") };
}
