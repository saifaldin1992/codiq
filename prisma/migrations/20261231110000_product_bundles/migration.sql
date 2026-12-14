-- Ideas study م-4 — a bundle: several products sold together for one price, behind one link.
-- The lines stay ordinary cart lines; whoever holds a bundle's products whole gets its saving,
-- spread over the lines in proportion to their price (services/bundles/allocation.ts) and
-- stored on each order line's discount_iqd.

CREATE TABLE product_bundles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NULL,
  price_iqd integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT product_bundles_id_store_uq UNIQUE (id, store_id),
  CONSTRAINT product_bundles_name_shape CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT product_bundles_description_size CHECK (char_length(description) <= 2000),
  CONSTRAINT product_bundles_price_positive CHECK (price_iqd > 0)
);
CREATE INDEX product_bundles_store_active_idx ON product_bundles (store_id, is_active);

-- The composite keys keep a bundle's items inside ITS store. A variant that is deleted for good
-- takes its line out of the bundle; the service then reads the bundle as incomplete.
CREATE TABLE product_bundle_items (
  bundle_id uuid NOT NULL,
  store_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  quantity integer NOT NULL,
  position integer NOT NULL,
  PRIMARY KEY (bundle_id, variant_id),
  CONSTRAINT product_bundle_items_bundle_fk FOREIGN KEY (bundle_id, store_id)
    REFERENCES product_bundles (id, store_id) ON DELETE CASCADE,
  CONSTRAINT product_bundle_items_variant_fk FOREIGN KEY (variant_id, store_id)
    REFERENCES product_variants (id, store_id) ON DELETE CASCADE,
  CONSTRAINT product_bundle_items_quantity_range CHECK (quantity BETWEEN 1 AND 99)
);
CREATE INDEX product_bundle_items_store_variant_idx ON product_bundle_items (store_id, variant_id);
