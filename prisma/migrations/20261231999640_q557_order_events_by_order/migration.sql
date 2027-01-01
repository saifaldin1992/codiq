-- ق-557 — an order is read with its status events by `order_id` alone: at checkout, and on every
-- page that shows it. The index that starts with `store_id` does not serve that.
--
-- rollback: the released code reads the same rows with or without it.
SET lock_timeout = '5s';

CREATE INDEX "order_status_events_order_idx" ON "order_status_events" ("order_id");
