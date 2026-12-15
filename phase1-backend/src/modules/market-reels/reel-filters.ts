/**
 * Ideas study S-7 (Gini reference, ق-274 left it out) — the reel feed narrowed to products on
 * offer or rated well, by the MARKET'S OWN RULES: `productPassesSql` is the products listing's
 * condition (the discount its card shows, after scheduled sales and hourly deals; «3+» and
 * «ممتاز» with enough reviews), so a reel under «عروض» is always a product the card calls
 * discounted. A reel with no product is never an offer.
 *
 * The rest of the feed's narrowing (store, product, words) and its two orders (newest with a
 * keyset cursor, most watched as one short list) are the same as `feedWhere`/`reelsFeed`.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { productPassesSql } from "../market-catalog/products.service.js";
import { cursorDate, type ListCursor } from "../../services/list-page.js";
import type { FeedInput } from "./reel-view.js";

const has = (column: Prisma.Sql, words: string) =>
  Prisma.sql`strpos(lower(COALESCE(${column}, '')), lower(${words})) > 0`;

/** The ids of one page, in feed order (`take` rows). */
export async function filteredReelIds(
  input: FeedInput,
  cursor: ListCursor | null,
  take: number
): Promise<string[]> {
  const trending = input.sort === "views";
  const where: Prisma.Sql[] = [
    Prisma.sql`r.status = 'approved' AND r.product_id IS NOT NULL`,
    productPassesSql(Prisma.sql`r.product_id`, input),
  ];
  if (input.storeSlug) where.push(Prisma.sql`rs.slug = ${input.storeSlug}`);
  if (input.productId) where.push(Prisma.sql`r.product_id = ${input.productId}::uuid`);
  if (input.q)
    where.push(
      Prisma.sql`(${has(Prisma.sql`r.caption`, input.q)} OR ${has(Prisma.sql`rp.name`, input.q)}
        OR ${has(Prisma.sql`rs.name`, input.q)})`
    );
  const at = cursor ? cursorDate(cursor) : null;
  if (!trending && cursor && at)
    where.push(Prisma.sql`(r.published_at, r.id) < (${at}, ${cursor.id}::uuid)`);
  const order = trending
    ? Prisma.sql`r.view_count DESC, r.id DESC`
    : Prisma.sql`r.published_at DESC, r.id DESC`;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT r.id::text AS id
      FROM market_reels r
      JOIN stores rs ON rs.id = r.store_id
      JOIN products rp
        ON rp.id = r.product_id AND rp.store_id = r.store_id AND rp.deleted_at IS NULL
     WHERE ${Prisma.join(where, " AND ")}
     ORDER BY ${order}
     LIMIT ${take}`;
  return rows.map((row) => row.id);
}
