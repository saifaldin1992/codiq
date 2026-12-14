-- Ideas study ك-3 (the market's half): one list of brands the platform keeps, each with a logo
-- and an address in the market (/brand/<slug>). A store links ITS brand to one of them, and the
-- brand's page in the market gathers the products of every store that did.
CREATE TABLE platform_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  name text NOT NULL,
  logo_object_key text NULL,
  logo_content_type text NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT platform_brands_slug_key UNIQUE (slug),
  CONSTRAINT platform_brands_slug_shape
    CHECK (char_length(slug) BETWEEN 2 AND 60 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT platform_brands_name_shape CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  CONSTRAINT platform_brands_logo_pair
    CHECK ((logo_object_key IS NULL) = (logo_content_type IS NULL))
);
-- The same name rule as a store's brands, so «samsung » and «Samsung» are one brand.
CREATE UNIQUE INDEX platform_brands_name_uq ON platform_brands (lower(btrim(name)));
-- The owner's list pages newest first.
CREATE INDEX platform_brands_created_id_idx ON platform_brands (created_at, id);

-- Deleting a platform brand unlinks the stores' brands; their products keep their store brand.
ALTER TABLE store_brands
  ADD COLUMN platform_brand_id uuid NULL REFERENCES platform_brands(id) ON DELETE SET NULL;
CREATE INDEX store_brands_platform_brand_idx ON store_brands (platform_brand_id)
  WHERE platform_brand_id IS NOT NULL;
