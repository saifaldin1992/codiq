-- ق-401 — the discount is worked out in bigint. price × percent passes an int4 from about
-- 21 million dinars, and one such product stopped every list that compares live prices.
CREATE OR REPLACE FUNCTION codiq_live_price(p_product uuid, p_base integer, p_at timestamptz)
RETURNS integer
LANGUAGE sql
STABLE PARALLEL SAFE
AS $$
  SELECT CASE WHEN pct IS NULL THEN p_base
              ELSE p_base - ceil(p_base::bigint * pct / 100.0)::int END
    FROM (SELECT greatest(codiq_live_deal_percent(p_product, p_at),
                          codiq_live_sale_percent(p_product, p_at)) AS pct) x
$$;
