/**
 * Storefront — the ORDERED rails of the public list (ق-200, ق-279): best selling, top rated, and
 * the merchant's own collections. Each ranks ids only; the catalog re-reads them through the one
 * card projection, so a card is byte-identical whichever rail it sits on. Split from catalog.ts.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { pinnedIds } from "../pinned-products.js";
import { collectionProductIds } from "../store-collections.service.js";

// ق-200: the front page's rails. Each is an ORDERING of the public list: ids are
// ranked here, then re-read through the same projection as every other card.
// Own cursor kinds, so a cursor from one rail can never page another.
const PUBLIC_BEST_SELLING_KIND = "storefront.products.best_selling";

const PUBLIC_TOP_RATED_KIND = "storefront.products.top_rated";

// ق-279: the merchant's own ordering of the same public list.
const PUBLIC_COLLECTION_KIND = "storefront.products.collection";

// ق-536: what the merchant pinned, in his order.
const PUBLIC_PINNED_KIND = "storefront.products.pinned";

/** Nobody scrolls past four dozen of «the best» — and a rail is a handful anyway. */
const PUBLIC_RAIL_CAP = 48;

type PublicProductSort = "newest" | "best_selling" | "top_rated" | "pinned";

function optionalProductSort(raw: unknown): PublicProductSort {
  if (raw === undefined || raw === null || raw === "" || raw === "newest") return "newest";
  if (raw === "best_selling" || raw === "top_rated" || raw === "pinned") return raw;
  throw new HttpError(
    422,
    "INVALID_PRODUCT_SORT",
    "الترتيب: الأحدث أو الأكثر مبيعاً أو الأعلى تقييماً."
  );
}

function categorySql(categoryIds: readonly string[] | undefined) {
  if (!categoryIds) return Prisma.empty;
  const ids = categoryIds.map((id) => Prisma.sql`${id}::uuid`);
  return Prisma.sql`AND p.category_id IN (${Prisma.join(ids)})`;
}

/**
 * Units sold per product, all time, platform-carried orders only — the same
 * two exclusions `analytics.service` applies: a cancelled or rejected order is
 * not a sale, and a counter sale (POS) never had a storefront.
 */
async function bestSellingIds(
  storeId: string,
  categoryIds: readonly string[] | undefined,
  cap: number
): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ product_id: string }>>(Prisma.sql`
    SELECT oi.product_id
      FROM order_items oi
      JOIN store_orders o ON o.id = oi.order_id
      JOIN products p ON p.id = oi.product_id AND p.store_id = o.store_id
     WHERE o.store_id = ${storeId}::uuid
       AND o.status NOT IN ('cancelled', 'rejected')
       AND o.source <> 'pos'
       AND oi.product_id IS NOT NULL
       AND p.is_active = true AND p.deleted_at IS NULL
       ${categorySql(categoryIds)}
     GROUP BY oi.product_id
     ORDER BY SUM(oi.quantity) DESC, MAX(p.name) ASC
     LIMIT ${cap}`);
  return rows.map((row) => row.product_id);
}

/**
 * Average rating per product (D-98): a withdrawn review does not count; a
 * hidden review's TEXT is hidden but its rating still counts, exactly as the
 * product page's own summary counts it. Ties break on how many rated it.
 */
async function topRatedIds(
  storeId: string,
  categoryIds: readonly string[] | undefined,
  cap: number
): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ product_id: string }>>(Prisma.sql`
    SELECT r.product_id
      FROM product_reviews r
      JOIN products p ON p.id = r.product_id AND p.store_id = r.store_id
     WHERE r.store_id = ${storeId}::uuid
       AND r.withdrawn_at IS NULL
       AND p.is_active = true AND p.deleted_at IS NULL
       ${categorySql(categoryIds)}
     GROUP BY r.product_id
     ORDER BY AVG(r.rating) DESC, COUNT(*) DESC, MAX(p.name) ASC
     LIMIT ${cap}`);
  return rows.map((row) => row.product_id);
}

/**
 * The rail this request asks for, or null for the plain catalog or a search. A collection wins
 * over everything (its link carries nothing else); a search wins over a sort.
 */
export async function railRanking(
  storeId: string,
  input: {
    rawSort: unknown;
    rawCollectionId: unknown;
    categoryIds: readonly string[] | undefined;
    searching: boolean;
  }
): Promise<{ kind: string; ids: string[]; collection: boolean } | null> {
  const sort = optionalProductSort(input.rawSort);
  if (typeof input.rawCollectionId === "string" && input.rawCollectionId) {
    const ids = await collectionProductIds(storeId, input.rawCollectionId);
    return { kind: PUBLIC_COLLECTION_KIND, ids, collection: true };
  }
  if (input.searching || sort === "newest") return null;
  if (sort === "pinned")
    return { kind: PUBLIC_PINNED_KIND, ids: await pinnedIds(storeId), collection: false };
  const ids =
    sort === "best_selling"
      ? await bestSellingIds(storeId, input.categoryIds, PUBLIC_RAIL_CAP)
      : await topRatedIds(storeId, input.categoryIds, PUBLIC_RAIL_CAP);
  const kind = sort === "best_selling" ? PUBLIC_BEST_SELLING_KIND : PUBLIC_TOP_RATED_KIND;
  return { kind, ids, collection: false };
}
