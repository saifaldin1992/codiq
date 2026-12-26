-- ق-534: a stocktake's category is one of its own store's.
SET lock_timeout = '5s';

CREATE TRIGGER stock_counts_category_store_match
  BEFORE INSERT OR UPDATE OF store_id, category_id ON stock_counts
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('product_categories', 'category_id');
