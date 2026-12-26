SET lock_timeout = '5s';

-- ق-535: a category's picture, its place among the store's categories, and whether shoppers see it.
-- Every place is zero until the merchant arranges them once: then the order is by name, as before.
ALTER TABLE product_categories
  ADD COLUMN position           integer NOT NULL DEFAULT 0,
  ADD COLUMN hidden             boolean NOT NULL DEFAULT false,
  ADD COLUMN image_object_key   text,
  ADD COLUMN image_content_type text,
  ADD COLUMN image_byte_size    integer;
