-- Ideas study ج-9: the merchant's own words to a shopper who just ordered, shown after checkout.
ALTER TABLE stores ADD COLUMN order_thanks_text TEXT;
ALTER TABLE stores ADD CONSTRAINT stores_order_thanks_text_len
  CHECK (order_thanks_text IS NULL OR char_length(order_thanks_text) BETWEEN 1 AND 300);
COMMENT ON COLUMN stores.order_thanks_text IS
  'ج-9: shown to the shopper right after their order is created. NULL: the platform''s line only.';
