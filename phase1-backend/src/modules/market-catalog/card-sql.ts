import { Prisma } from "@prisma/client";

/**
 * The FROM of every market product card: the product, its store and merchant, its market
 * stats, its options (price range, stock), the hourly deal running on it now, and its image.
 * Callers alias the product as `p` and read the price range from `v`.
 *
 * Phase 23 — the live price without a function call per option. codiq_live_price() is the list
 * price less the larger of the live hourly deal and the store's live sale; this reads that
 * percentage ONCE per product — the deal from `dl`, which this statement joins anyway, the sale
 * from the product row — and applies it to the cheapest and dearest option. The same answer:
 * price − ceil(price × pct / 100) never falls as the price rises (pct ≤ 100), so the cheapest
 * option stays the cheapest after the discount. Measured (20,000 products, «عطر» matching
 * 2,000): the call per option was 490 of a search's 590 ms (market-list-price.integration).
 */
const LIVE_OPTIONS = Prisma.sql`
           min(pv.price_iqd) AS list_min_price,
           max(pv.price_iqd) AS list_max_price,
           bool_or(pv.stock_quantity > 0) AS in_stock,
           bool_or(pv.stock_quantity > 0
                   AND pv.stock_quantity <= GREATEST(pv.low_stock_threshold, 3)) AS low_stock,
           count(*)::int AS variant_count
      FROM product_variants pv
     WHERE pv.is_active AND pv.deleted_at IS NULL`;
/** Marketplace M8a: the hourly deals running now. */
const LIVE_DEALS = Prisma.sql`
           d.percent_off AS deal_percent, ds.ends_at AS deal_ends_at
      FROM market_deals d
      JOIN market_deal_slots ds ON ds.id = d.slot_id
      JOIN market_campaigns dc ON dc.id = ds.campaign_id
     WHERE d.status = 'approved' AND dc.is_published
       AND ds.starts_at <= now() AND ds.ends_at > now()`;

const OWNERS = Prisma.sql`
  JOIN stores st ON st.id = p.store_id
  JOIN merchants m_acc ON m_acc.id = st.merchant_id
  LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.store_id = p.store_id
  LEFT JOIN product_market_stats s ON s.product_id = p.id`;
/** The options and the deal of each product as it is reached: for a few products of many. */
const OF_EACH = Prisma.sql`
  JOIN LATERAL (
    SELECT ${LIVE_OPTIONS} AND pv.product_id = p.id AND pv.store_id = p.store_id
  ) vl ON vl.list_min_price IS NOT NULL
  LEFT JOIN LATERAL (
    SELECT ${LIVE_DEALS} AND d.product_id = p.id
     ORDER BY d.percent_off DESC, ds.ends_at ASC
     LIMIT 1
  ) dl ON true`;
/** The same two, read once for every product: for the whole market in one order. */
const OF_ALL = Prisma.sql`
  JOIN (SELECT pv.product_id, ${LIVE_OPTIONS} GROUP BY pv.product_id) vl
    ON vl.product_id = p.id
  LEFT JOIN (
    SELECT DISTINCT ON (d.product_id) d.product_id, ${LIVE_DEALS}
     ORDER BY d.product_id, d.percent_off DESC, ds.ends_at ASC
  ) dl ON dl.product_id = p.id`;
const LIVE_PRICE = Prisma.sql`
  CROSS JOIN LATERAL (
    SELECT GREATEST(
             dl.deal_percent::int,
             CASE WHEN p.sale_starts_at <= now() AND p.sale_ends_at > now()
                  THEN p.sale_percent::int END
           ) AS pct
  ) lp
  CROSS JOIN LATERAL (
    -- bigint (ق-401): price × percent passes an int4 from about 21 million dinars.
    SELECT vl.list_min_price - COALESCE(ceil(vl.list_min_price::bigint * lp.pct / 100.0)::int, 0)
             AS min_price,
           vl.list_max_price - COALESCE(ceil(vl.list_max_price::bigint * lp.pct / 100.0)::int, 0)
             AS max_price,
           vl.list_min_price, vl.in_stock, vl.low_stock, vl.variant_count
  ) v`;
/** The rest of a card, after `FROM … products p`. */
const CARD = Prisma.sql`${OWNERS}${OF_EACH}${LIVE_PRICE}
  LEFT JOIN LATERAL (
    SELECT pi.id FROM product_images pi
     WHERE pi.product_id = p.id AND pi.store_id = p.store_id
     ORDER BY pi.sort_order, pi.id LIMIT 1
  ) img ON true`;

/** Every read of the list starts here: what is in the bin has no card. */
const LIVE_PRODUCTS = Prisma.sql`(SELECT * FROM products WHERE deleted_at IS NULL) p`;

export const BASE_FROM = Prisma.sql`FROM ${LIVE_PRODUCTS} ${CARD}`;

/**
 * ق-568 — a page of the list in two steps of one statement: its products are chosen and ordered
 * without their cards, then only they are given one. Every order reads the same rows, so none is
 * slower than another. Measured on 20,000 products: 200 ms an order before, 35 after.
 */
export const pickFrom = (wholeMarket: boolean) =>
  Prisma.sql`FROM ${LIVE_PRODUCTS} ${OWNERS}${wholeMarket ? OF_ALL : OF_EACH}${LIVE_PRICE}`;
/** The cards of the products a CTE named `picked` chose. */
export const PICKED_CARDS = Prisma.sql`
  FROM picked JOIN ${LIVE_PRODUCTS} ON p.id = picked.id ${CARD}`;
