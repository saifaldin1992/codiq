-- ق-565 — «أقرب نقطة دالة» stands in the place of the detailed address. The street an address was
-- saved with stays where it is and is read before its landmark; a new address has none.
--
-- rollback: the released code writes both columns, and reads an empty street as it reads any text.
SET lock_timeout = '5s';

ALTER TABLE customer_addresses
  ALTER COLUMN full_address SET DEFAULT '',
  DROP CONSTRAINT customer_addresses_landmark_length,
  ADD CONSTRAINT customer_addresses_landmark_length CHECK (char_length(landmark) <= 300) NOT VALID;

-- An order sent to an address saved before carries its street too: 1000, the dash and 200.
ALTER TABLE store_orders
  DROP CONSTRAINT store_orders_landmark_length,
  ADD CONSTRAINT store_orders_landmark_length
    CHECK (char_length(shipping_landmark) <= 1300) NOT VALID;
