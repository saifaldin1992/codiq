/**
 * ق-557 — the percentages off a product that run now or start later, from the two places
 * codiq_live_price() reads: its scheduled sale and its approved deals. The till keeps them with
 * its copy of the catalogue, so a sale starts and ends on time with no connection.
 */
import { Prisma, type PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;
type Row = { product_id: string; percent: number; starts_at: Date; ends_at: Date };

export async function withPriceCuts<T extends { id: string }>(db: Db, products: T[]) {
  const ids = products.map((product) => product.id);
  const rows = ids.length
    ? await db.$queryRaw<Row[]>(Prisma.sql`
    SELECT p.id AS product_id, p.sale_percent::int AS percent,
           p.sale_starts_at AS starts_at, p.sale_ends_at AS ends_at
      FROM products p
     WHERE p.id = ANY(${ids}::uuid[]) AND p.deleted_at IS NULL AND p.sale_ends_at > now()
    UNION ALL
    SELECT d.product_id, d.percent_off::int, s.starts_at, s.ends_at
      FROM market_deals d
      JOIN market_deal_slots s ON s.id = d.slot_id
      JOIN market_campaigns c ON c.id = s.campaign_id
     WHERE d.product_id = ANY(${ids}::uuid[]) AND d.status = 'approved' AND c.is_published
       AND s.ends_at > now()`)
    : [];
  return products.map((product) => ({
    ...product,
    cuts: rows
      .filter((row) => row.product_id === product.id)
      .map((row) => ({ percent: row.percent, startsAt: row.starts_at, endsAt: row.ends_at })),
  }));
}
