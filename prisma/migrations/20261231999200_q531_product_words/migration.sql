SET lock_timeout = '5s';
-- ق-531: what a search engine reads of a product, when the merchant writes it, and the lists of
-- sizes and colours he keeps for his next products. A list is a suggestion: no product points at it.
ALTER TABLE products
  ADD COLUMN seo_title text
    CONSTRAINT products_seo_title_length CHECK (char_length(seo_title) BETWEEN 1 AND 70),
  ADD COLUMN seo_description text
    CONSTRAINT products_seo_description_length CHECK (char_length(seo_description) BETWEEN 1 AND 160);
CREATE TABLE store_option_lists (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  sizes      text[] NOT NULL DEFAULT '{}',
  colours    jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(colours) = 'array'),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT store_option_lists_store_name_uq UNIQUE (store_id, name),
  CONSTRAINT store_option_lists_not_empty
    CHECK (cardinality(sizes) > 0 OR jsonb_array_length(colours) > 0)
);
