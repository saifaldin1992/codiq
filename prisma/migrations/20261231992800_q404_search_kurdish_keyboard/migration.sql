-- ق-404 — a word typed on a Kurdish keyboard is the word typed on an Arabic one.
--
-- Version 1 folds the Kurdish kaf, yeh and ae. The fourth letter a Kurdish keyboard writes with
-- its own codepoint is the heh: ھ (U+06BE), and beside it the two Persian and Urdu forms ۀ and ہ
-- (U+06C0, U+06C1). They are the same letter, drawn the same way, and version 2 folds them to ه.
-- ڕ ڵ ۆ ێ stay distinct letters until a Kurdish reader answers (ق-144).
--
-- A stored generated column is not recomputed when its function changes, so the rule is a new
-- function and the columns are generated again from it, under the same names, with their indexes.
--
-- rollback: the columns return under the same names in this same migration; the released code
-- reads them as before, and only misses a word typed with ھ.
--
-- Version 1 is named with its schema: a restored backup fills these columns with an empty
-- search_path (`pnpm backup:drill`).
CREATE FUNCTION codiq_ar_normalize_v2(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $fn$
  SELECT translate(public.codiq_ar_normalize_v1($1), U&'\06BE\06C0\06C1', U&'\0647\0647\0647');
$fn$;

COMMENT ON FUNCTION codiq_ar_normalize_v2(text) IS
  'ق-404: version 1 and the heh of the Kurdish keyboard. Never edited in place — see version 1.';

ALTER TABLE products
  DROP COLUMN search_name, DROP COLUMN search_sku, DROP COLUMN search_description;
ALTER TABLE products
  ADD COLUMN search_name        text GENERATED ALWAYS AS (codiq_ar_normalize_v2(name)) STORED,
  ADD COLUMN search_sku         text GENERATED ALWAYS AS (codiq_ar_normalize_v2(sku)) STORED,
  ADD COLUMN search_description text GENERATED ALWAYS AS (codiq_ar_normalize_v2(description)) STORED;

ALTER TABLE customers DROP COLUMN search_full_name, DROP COLUMN search_email;
ALTER TABLE customers
  ADD COLUMN search_full_name text GENERATED ALWAYS AS (codiq_ar_normalize_v2(full_name)) STORED,
  ADD COLUMN search_email     text GENERATED ALWAYS AS (codiq_ar_normalize_v2(email)) STORED;

ALTER TABLE store_orders DROP COLUMN search_order_number, DROP COLUMN search_customer_name;
ALTER TABLE store_orders
  ADD COLUMN search_order_number  text
    GENERATED ALWAYS AS (codiq_ar_normalize_v2(order_number)) STORED,
  ADD COLUMN search_customer_name text
    GENERATED ALWAYS AS (codiq_ar_normalize_v2(customer_name)) STORED;

ALTER TABLE help_articles DROP COLUMN search_text;
ALTER TABLE help_articles ADD COLUMN search_text text
  GENERATED ALWAYS AS (codiq_ar_normalize_v2(question || ' ' || answer)) STORED;

CREATE INDEX products_search_name_trgm_idx ON products USING gin (search_name gin_trgm_ops);
CREATE INDEX products_search_sku_trgm_idx ON products USING gin (search_sku gin_trgm_ops);
CREATE INDEX products_search_description_trgm_idx
  ON products USING gin (search_description gin_trgm_ops);
CREATE INDEX customers_search_full_name_trgm_idx
  ON customers USING gin (search_full_name gin_trgm_ops);
CREATE INDEX customers_search_email_trgm_idx ON customers USING gin (search_email gin_trgm_ops);
CREATE INDEX store_orders_search_order_number_trgm_idx
  ON store_orders USING gin (search_order_number gin_trgm_ops);
CREATE INDEX store_orders_search_customer_name_trgm_idx
  ON store_orders USING gin (search_customer_name gin_trgm_ops);
