-- ق-543 — the market cart holds a line for each choice: an option with one set of paid add-ons
-- apart from the same option with another set, or with none.
--
-- rollback: the released code writes one line per option, which this key accepts as well.
SET lock_timeout = '5s';

-- The key compares the list as written, so every list is kept in one order.
UPDATE market_cart_items
  SET addon_ids = ARRAY(SELECT DISTINCT id FROM unnest(addon_ids) AS id ORDER BY id)
  WHERE cardinality(addon_ids) > 1;

ALTER TABLE market_cart_items
  ADD CONSTRAINT market_cart_items_choice_key UNIQUE (cart_id, variant_id, addon_ids);
ALTER TABLE market_cart_items DROP CONSTRAINT market_cart_items_cart_variant_key;
