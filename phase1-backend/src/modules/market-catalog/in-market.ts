/**
 * What the market shows of a product, said once: its store is listed and open, it is on sale, and
 * it has a picture (ق-542). Callers alias the product as `p`, its store `st`, its merchant `m_acc`.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { LISTED_STORE } from "../market-stores/closed-for-orders.js";

const LIVE_PRODUCT = Prisma.sql`p.is_active AND p.deleted_at IS NULL`;
const HAS_PICTURE = Prisma.sql`EXISTS (
  SELECT 1 FROM product_images pic WHERE pic.product_id = p.id)`;
export const IN_MARKET = Prisma.sql`${LISTED_STORE} AND ${LIVE_PRODUCT} AND ${HAS_PICTURE}`;

/** Of these products, those another one on sale in the same store shares its name with. */
export async function twinsAmong(storeId: string, ids: string[]) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT p.id FROM products p
     WHERE p.store_id = ${storeId}::uuid AND p.id = ANY(${ids}::uuid[]) AND ${LIVE_PRODUCT}
       AND EXISTS (SELECT 1 FROM products other
                    WHERE other.store_id = p.store_id AND other.search_name = p.search_name
                      AND other.id <> p.id AND other.is_active AND other.deleted_at IS NULL)`;
  return new Set(rows.map((row) => row.id));
}

/** For the owner, of each store's products on sale: how many have no picture, or share a name. */
export async function productFlagsOf(storeIds: string[]) {
  const rows = await prisma.$queryRaw<{ store_id: string; bare: number; twins: number }[]>`
    SELECT store_id, sum(bare)::int AS bare, COALESCE(sum(n) FILTER (WHERE n > 1), 0)::int AS twins
      FROM (SELECT p.store_id, count(*) AS n, count(*) FILTER (WHERE NOT ${HAS_PICTURE}) AS bare
              FROM products p
             WHERE p.store_id = ANY(${storeIds}::uuid[]) AND p.deleted_at IS NULL
               AND ${LIVE_PRODUCT}
             GROUP BY p.store_id, p.search_name) named
     GROUP BY store_id`;
  const flags = new Map(rows.map(({ store_id, bare, twins }) => [store_id, { bare, twins }]));
  return (storeId: string) => flags.get(storeId) ?? { bare: 0, twins: 0 };
}
