-- Ideas study ك-4 — a product's scheduled sale: a percentage off between two instants,
-- and the price comes back by itself when the window closes. It joins the ONE price rule
-- (codiq_live_price, migration 20261121180000): the cart snapshots, the store and market
-- listings and the checkout's FOR UPDATE read all ask that function, so the sale is
-- charged exactly while it runs and a cart priced inside the window and paid after it
-- fails CART_PRICE_CHANGED and is re-priced. With an approved hourly deal at the same
-- instant the shopper gets the larger of the two percentages — they never stack.
ALTER TABLE products
  ADD COLUMN sale_percent   SMALLINT,
  ADD COLUMN sale_starts_at TIMESTAMPTZ(6),
  ADD COLUMN sale_ends_at   TIMESTAMPTZ(6),
  ADD CONSTRAINT products_sale_all_or_none CHECK (
    (sale_percent IS NULL) = (sale_starts_at IS NULL)
    AND (sale_percent IS NULL) = (sale_ends_at IS NULL)
  ),
  ADD CONSTRAINT products_sale_percent CHECK (sale_percent IS NULL OR sale_percent BETWEEN 1 AND 90),
  ADD CONSTRAINT products_sale_window CHECK (
    sale_ends_at IS NULL OR (sale_ends_at > sale_starts_at AND sale_ends_at - sale_starts_at <= interval '90 days')
  );

-- The sale off one product at one instant, or NULL.
CREATE FUNCTION codiq_live_sale_percent(p_product UUID, p_at TIMESTAMPTZ) RETURNS INTEGER
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT p.sale_percent::int
    FROM products p
   WHERE p.id = p_product AND p.sale_starts_at <= p_at AND p.sale_ends_at > p_at
$$;

-- Unchanged but for the sale: the larger of the deal's and the sale's percentage
-- (greatest() skips a NULL), rounded DOWN to the dinar in the shopper's favour.
CREATE OR REPLACE FUNCTION codiq_live_price(p_product UUID, p_base INTEGER, p_at TIMESTAMPTZ) RETURNS INTEGER
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN pct IS NULL THEN p_base ELSE p_base - ceil(p_base * pct / 100.0)::int END
    FROM (SELECT greatest(codiq_live_deal_percent(p_product, p_at),
                          codiq_live_sale_percent(p_product, p_at)) AS pct) x
$$;
