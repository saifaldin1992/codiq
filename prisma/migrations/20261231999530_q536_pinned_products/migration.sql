-- ق-536: the products a merchant pins at the front of the store, in this order.
SET lock_timeout = '5s';

ALTER TABLE products ADD COLUMN pin_position smallint;
ALTER TABLE products ADD CONSTRAINT products_pin_position_check
  CHECK (pin_position BETWEEN 1 AND 10) NOT VALID;
ALTER TABLE products VALIDATE CONSTRAINT products_pin_position_check;
CREATE INDEX products_pinned_idx ON products (store_id, pin_position)
  WHERE pin_position IS NOT NULL;
