SET lock_timeout = '5s';
-- ق-524: an order whose goods reach this amount, after the store's own discounts, pays no
-- delivery fee. Null: the store has no such amount.
ALTER TABLE stores
  ADD COLUMN free_delivery_from_iqd integer,
  ADD CONSTRAINT stores_free_delivery_from_positive CHECK (free_delivery_from_iqd > 0);
