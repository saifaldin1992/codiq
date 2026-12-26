SET lock_timeout = '5s';
-- ق-526: the least an order's goods must come to (null: no such amount), and two boxes the
-- merchant may ask the shopper to fill in: a second phone number, and a note.
ALTER TABLE stores
  ADD COLUMN min_order_iqd integer,
  ADD COLUMN ask_second_phone boolean NOT NULL DEFAULT false,
  ADD COLUMN ask_order_note boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT stores_min_order_positive CHECK (min_order_iqd > 0);
ALTER TABLE store_orders ADD COLUMN second_phone text;
