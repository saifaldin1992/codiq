-- Phase 33 (ق-271, ق-281): a link that shows an unpublished product for 24 hours.
--
-- The merchant asks for a link to a draft (or a hidden product) and sends it to
-- whoever should see the page before shoppers do. Only the SHA-256 of the token
-- is stored; the token itself is shown once.
--
-- TWENTY-FOUR HOURS IS THE DATABASE'S RULE, not the service's: on insert a
-- trigger stamps both moments from the database clock, whatever the caller sent,
-- and a CHECK refuses any later update that would stretch the link past a day. The link belongs to its product through (id, store_id), so it
-- cannot point across stores, and it dies with the product.

BEGIN;

CREATE TABLE product_preview_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL,
  product_id UUID NOT NULL,
  token_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ(3) NOT NULL DEFAULT now() + interval '24 hours',
  CONSTRAINT product_preview_links_token_uq UNIQUE (token_hash),
  CONSTRAINT product_preview_links_product_fkey FOREIGN KEY (product_id, store_id)
    REFERENCES products (id, store_id) ON DELETE CASCADE,
  CONSTRAINT product_preview_links_lifetime CHECK (
    expires_at > created_at AND expires_at <= created_at + interval '24 hours'
  )
);
CREATE INDEX product_preview_links_store_expiry_idx ON product_preview_links (store_id, expires_at);
CREATE INDEX product_preview_links_product_idx ON product_preview_links (product_id, store_id);

CREATE FUNCTION codiq_product_preview_lifetime() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.created_at := now();
  NEW.expires_at := now() + interval '24 hours';
  RETURN NEW;
END;
$$;

CREATE TRIGGER product_preview_links_lifetime
  BEFORE INSERT ON product_preview_links
  FOR EACH ROW EXECUTE FUNCTION codiq_product_preview_lifetime();

COMMIT;
