-- ق-460 — what the server already refuses, the database refuses too: a customer without a name, a
-- birthday that has not come, and a subscription payment written on another merchant's subscription.
--
-- rollback: the released code writes none of these, and no query of it reads the dropped indexes.
SET lock_timeout = '5s';

UPDATE customers SET full_name = 'زبون بلا اسم' WHERE full_name !~ '\S';
UPDATE customers SET birth_date = NULL WHERE birth_date > CURRENT_DATE + 1;

ALTER TABLE customers ADD CONSTRAINT customers_has_a_name CHECK (full_name ~ '\S');
-- A day more than today: midnight in Baghdad comes before the database's own.
ALTER TABLE customers DROP CONSTRAINT customers_birth_date_plausible;
ALTER TABLE customers ADD CONSTRAINT customers_birth_date_plausible CHECK (
  birth_date IS NULL OR (birth_date >= DATE '1900-01-01' AND birth_date <= CURRENT_DATE + 1)
);

ALTER TABLE merchant_subscriptions
  ADD CONSTRAINT merchant_subscriptions_id_merchant_unique UNIQUE (id, merchant_id);
ALTER TABLE subscription_payments DROP CONSTRAINT subscription_payments_subscription_id_fkey;
ALTER TABLE subscription_payments ADD CONSTRAINT subscription_payments_subscription_fkey
  FOREIGN KEY (subscription_id, merchant_id)
  REFERENCES merchant_subscriptions (id, merchant_id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- Search reads the normalized columns (`search_*`), each with an index of its own; these five are
-- kept up to date on every write and read by nothing.
DROP INDEX customers_full_name_trgm_idx;
DROP INDEX products_name_trgm_idx;
DROP INDEX products_sku_trgm_idx;
DROP INDEX store_orders_order_number_trgm_idx;
DROP INDEX stores_verified_at_idx;
