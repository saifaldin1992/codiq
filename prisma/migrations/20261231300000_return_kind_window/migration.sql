-- ق-315 (س-8) — the shopper chooses «استبدال» or «استرداد», and each store sets its own
-- return window, 7 days from delivery by default.
--
-- The window may not pass the finance window (15 days, RETURN_REVERSAL_WINDOW_DAYS): a
-- request the merchant may approve but whose money can no longer be reversed automatically
-- is the silent loss CD-3 exists to prevent.
ALTER TABLE stores
  ADD COLUMN return_window_days SMALLINT NOT NULL DEFAULT 7,
  ADD CONSTRAINT stores_return_window_days_range CHECK (return_window_days BETWEEN 1 AND 15);

-- A refund is the CD-3 path (the order becomes `returned`, the ledger reverses). An exchange
-- leaves the delivered order as it is and sends a new one at no price — that order's id is
-- kept on the request.
ALTER TABLE return_requests
  ADD COLUMN kind TEXT NOT NULL DEFAULT 'refund',
  ADD COLUMN exchange_order_id UUID,
  ADD CONSTRAINT return_requests_kind_allowed CHECK (kind IN ('refund', 'exchange')),
  ADD CONSTRAINT return_requests_exchange_only_for_exchange
    CHECK (exchange_order_id IS NULL OR kind = 'exchange'),
  ADD CONSTRAINT return_requests_exchange_order_fkey FOREIGN KEY (exchange_order_id, store_id)
    REFERENCES store_orders (id, store_id) ON DELETE SET NULL (exchange_order_id);
CREATE INDEX return_requests_exchange_order_idx ON return_requests (exchange_order_id)
  WHERE exchange_order_id IS NOT NULL;

-- The replacement order is an ordinary order with its own source, so reports can tell it
-- from a sale.
ALTER TABLE store_orders DROP CONSTRAINT store_orders_source_allowed;
ALTER TABLE store_orders ADD CONSTRAINT store_orders_source_allowed
  CHECK (source IN ('legacy', 'storefront', 'pos', 'manual', 'exchange')) NOT VALID;
ALTER TABLE store_orders VALIDATE CONSTRAINT store_orders_source_allowed;
