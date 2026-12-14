-- Ideas study س-6: up to three photos with a review — what the parcel really looked like. The
-- review's own rules carry them: the merchant's «hide» hides them with the text, and a withdrawn
-- review takes them with it. The cap of three is the service's (counted under a row lock).
-- The composite key keeps a photo on a review of ITS store (as every store-scoped FK here).
ALTER TABLE product_reviews ADD CONSTRAINT product_reviews_id_store_uq UNIQUE (id, store_id);
CREATE TABLE product_review_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  review_id uuid NOT NULL,
  object_key text NOT NULL UNIQUE,
  content_type text NOT NULL,
  byte_size integer NOT NULL CHECK (byte_size > 0),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT product_review_photos_review_fk FOREIGN KEY (review_id, store_id)
    REFERENCES product_reviews (id, store_id) ON DELETE CASCADE
);
CREATE INDEX product_review_photos_review_idx ON product_review_photos (review_id, created_at);
CREATE INDEX product_review_photos_store_idx ON product_review_photos (store_id);
