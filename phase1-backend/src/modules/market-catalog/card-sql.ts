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
export const BASE_FROM = Prisma.sql`
  FROM products p
  JOIN stores st ON st.id = p.store_id
  JOIN merchants m_acc ON m_acc.id = st.merchant_id
  LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.store_id = p.store_id
  LEFT JOIN product_market_stats s ON s.product_id = p.id
  JOIN LATERAL (
    SELECT min(pv.price_iqd) AS list_min_price,
           max(pv.price_iqd) AS list_max_price,
           bool_or(pv.stock_quantity > 0) AS in_stock,
           bool_or(pv.stock_quantity > 0
                   AND pv.stock_quantity <= GREATEST(pv.low_stock_threshold, 3)) AS low_stock,
           count(*)::int AS variant_count
      FROM product_variants pv
     WHERE pv.product_id = p.id AND pv.store_id = p.store_id
       AND pv.is_active AND pv.deleted_at IS NULL
  ) vl ON vl.list_min_price IS NOT NULL
  LEFT JOIN LATERAL (
    -- Marketplace M8a: the hourly deal running on this product now, if any.
    SELECT d.percent_off AS deal_percent, ds.ends_at AS deal_ends_at
      FROM market_deals d
      JOIN market_deal_slots ds ON ds.id = d.slot_id
      JOIN market_campaigns dc ON dc.id = ds.campaign_id
     WHERE d.product_id = p.id AND d.status = 'approved' AND dc.is_published
       AND ds.starts_at <= now() AND ds.ends_at > now()
     ORDER BY d.percent_off DESC, ds.ends_at ASC
     LIMIT 1
  ) dl ON true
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
  ) v
  LEFT JOIN LATERAL (
    SELECT pi.id FROM product_images pi
     WHERE pi.product_id = p.id AND pi.store_id = p.store_id
     ORDER BY pi.sort_order, pi.id LIMIT 1
  ) img ON true`;
