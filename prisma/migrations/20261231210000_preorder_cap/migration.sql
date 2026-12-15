-- Ideas study س-5: how many pre-order units the merchant will take before booking closes.
ALTER TABLE products ADD COLUMN preorder_cap INTEGER;
ALTER TABLE products ADD CONSTRAINT products_preorder_cap_positive
  CHECK (preorder_cap IS NULL OR preorder_cap BETWEEN 1 AND 100000);
COMMENT ON COLUMN products.preorder_cap IS
  'س-5: units of a pre-order product that open orders may hold at once. NULL: no cap.';
