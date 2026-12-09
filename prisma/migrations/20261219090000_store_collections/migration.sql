-- Phase 33 (ق-271, ق-279): the store's own hand-picked collections.
--
-- A collection is a titled, ordered list of the store's products that the
-- merchant curates himself («عروض العيد», «هدايا تحت ٢٥ ألف»). Manual only at
-- launch (ق-271): no rules, no automatic membership.
--
-- A COLLECTION NEVER CROSSES STORES, and the database is what says so: every
-- item carries the store id and references BOTH its collection and its product
-- through (id, store_id). An item pairing store A's collection with store B's
-- product is not a row Postgres will accept, whatever the code does.

BEGIN;

CREATE TABLE store_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT store_collections_title_length CHECK (char_length(btrim(title)) BETWEEN 1 AND 60),
  CONSTRAINT store_collections_id_store_uq UNIQUE (id, store_id)
);
CREATE INDEX store_collections_store_position_idx ON store_collections (store_id, position);

CREATE TABLE store_collection_products (
  collection_id UUID NOT NULL,
  store_id UUID NOT NULL,
  product_id UUID NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id),
  CONSTRAINT store_collection_products_collection_fkey FOREIGN KEY (collection_id, store_id)
    REFERENCES store_collections (id, store_id) ON DELETE CASCADE,
  CONSTRAINT store_collection_products_product_fkey FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id) ON DELETE CASCADE
);
CREATE INDEX store_collection_products_product_idx ON store_collection_products (product_id, store_id);

COMMIT;
