-- ق-469 (الشغلة 20) — each store numbers its orders for itself: 1001, 1002, … The row holds the
-- last number given, and an order takes the next one inside its own transaction, so an order that
-- was not placed leaves no hole. Orders already placed keep the number they have.
--
-- ق-470 — «أقرب نقطة دالة»: a line of its own beside the address, never required.
--
-- rollback: the released code writes its own long numbers and names none of these; the counter
-- stands still until the new code is back, and no number is given twice.
SET lock_timeout = '5s';

CREATE TABLE store_order_counters (
  store_id uuid PRIMARY KEY REFERENCES stores(id) ON DELETE CASCADE,
  last_number integer NOT NULL,
  CONSTRAINT store_order_counters_positive CHECK (last_number > 0)
);

ALTER TABLE customer_addresses
  ADD COLUMN landmark text,
  ADD CONSTRAINT customer_addresses_landmark_length CHECK (char_length(landmark) <= 200) NOT VALID;
ALTER TABLE store_orders
  ADD COLUMN shipping_landmark text,
  ADD CONSTRAINT store_orders_landmark_length CHECK (char_length(shipping_landmark) <= 200) NOT VALID;
