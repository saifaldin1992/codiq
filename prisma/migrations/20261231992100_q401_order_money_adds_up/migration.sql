-- ق-401 — the money on an order adds up, in the database and not only in the code that writes it.
--
--   · an order's total is its goods, less every discount, plus delivery;
--   · a line's total is its price times its quantity (its own discount is a separate column);
--   · an order completes ONCE in the ledger, as it already reverses once.
--
-- The sums are taken in bigint so that the check itself cannot overflow.
ALTER TABLE "store_orders" ADD CONSTRAINT "store_orders_total_is_its_parts" CHECK (
  "total_iqd"::bigint = "subtotal_iqd"::bigint + "delivery_fee_iqd" - "discount_iqd"
    - "loyalty_discount_iqd" - "platform_discount_iqd"
);

ALTER TABLE "order_items" ADD CONSTRAINT "order_items_line_total_is_price_times_quantity" CHECK (
  "line_total_iqd"::bigint = "unit_price_iqd"::bigint * "quantity"
);

CREATE UNIQUE INDEX "ledger_entries_one_completion_per_order"
  ON "ledger_entries" ("order_id") WHERE "entry_type" = 'order_completed';
