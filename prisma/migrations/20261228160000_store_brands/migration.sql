-- Ideas study ك-3 (the store's half): brands a store keeps («نسيج», «Samsung»…) and puts its
-- products under, so a shopper can browse the store by brand. One brand per product; NULL is no
-- brand. The cross-store brand page in the market is a separate, later step.
CREATE TABLE store_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT store_brands_id_store_uq UNIQUE (id, store_id),
  CONSTRAINT store_brands_name_shape CHECK (char_length(btrim(name)) BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX store_brands_store_name_uq ON store_brands (store_id, lower(btrim(name)));

-- The composite key keeps a product under a brand of ITS store. RESTRICT: the service clears
-- the brand from its products before it deletes the brand, in the same transaction.
ALTER TABLE products ADD COLUMN brand_id uuid NULL;
ALTER TABLE products
  ADD CONSTRAINT products_brand_fk FOREIGN KEY (brand_id, store_id)
  REFERENCES store_brands (id, store_id) ON DELETE RESTRICT;
CREATE INDEX products_store_brand_idx ON products (store_id, brand_id);
