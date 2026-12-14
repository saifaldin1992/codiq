-- Ideas study ج-1 — the order a merchant enters by hand (a phone call, a message, a walk-in
-- who wants delivery). It is an ordinary order from here on: the same statuses, courier,
-- ledger and reservations as a storefront order; only where it came from differs.

ALTER TABLE store_orders DROP CONSTRAINT store_orders_source_allowed;
ALTER TABLE store_orders ADD CONSTRAINT store_orders_source_allowed
  CHECK (source IN ('legacy', 'storefront', 'pos', 'manual')) NOT VALID;
ALTER TABLE store_orders VALIDATE CONSTRAINT store_orders_source_allowed;

-- Decision (4): a discount per line, up to the line's price. The order's discount_iqd is the
-- sum of its lines' (the commission base subtracts it as it does a coupon's). Every existing
-- line carries 0: a coupon's discount stays on the order, it is not spread over lines.
ALTER TABLE order_items
  ADD COLUMN discount_iqd INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT order_items_discount_within_line CHECK (
    discount_iqd >= 0 AND discount_iqd::BIGINT <= unit_price_iqd::BIGINT * quantity
  );
