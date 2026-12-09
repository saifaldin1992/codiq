-- Phase 33 (ق-271, ق-280): nothing is public unless it was published on purpose.
--
-- The owner's decision (ق-280, option أ): a product the merchant adds starts as a
-- DRAFT and no shopper sees it until he presses «نشر». The storefront, the market,
-- search, carts and the till already show only `is_active` products, so a draft is
-- simply a product that is not active AND has never been published — no public read
-- has to learn a new rule, and none can forget one.
--
--   draft      published_at IS NULL            (therefore is_active = false)
--   published  is_active                       (published_at set)
--   hidden     NOT is_active, published_at set (the merchant took it down)
--
-- `published_at` is the FIRST moment it went public, recorded by a trigger on
-- whatever path activates it, so code cannot activate a product and forget to say
-- when. Existing products were public the moment they were created, so they are
-- backfilled with created_at — none of them becomes a draft.

BEGIN;

ALTER TABLE products ADD COLUMN published_at TIMESTAMPTZ(3);
UPDATE products SET published_at = created_at;

CREATE FUNCTION codiq_product_published_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_active AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER products_published_at
  BEFORE INSERT OR UPDATE OF is_active, published_at ON products
  FOR EACH ROW EXECUTE FUNCTION codiq_product_published_at();

-- The default variant is born a copy of its product (20260826120000), is_active
-- included — so a product born a DRAFT has a switched-off default variant, and
-- publishing it would show a product with nothing to buy. That «off» came from the
-- draft, not from the merchant: the first publication switches the default variant
-- on with it. Later hides and shows never touch variants.
CREATE FUNCTION codiq_product_first_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL THEN
    UPDATE product_variants SET is_active = true
     WHERE product_id = NEW.id AND is_default AND NOT is_active;
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER products_first_publication
  AFTER UPDATE OF is_active, published_at ON products
  FOR EACH ROW EXECUTE FUNCTION codiq_product_first_publication();

-- A live product always says when it went live; a draft is never live.
ALTER TABLE products
  ADD CONSTRAINT products_active_implies_published CHECK (NOT is_active OR published_at IS NOT NULL);

COMMIT;
