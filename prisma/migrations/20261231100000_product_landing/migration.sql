-- Ideas study م-1 — the product page as an ad landing page: an inline order form, a floating
-- «اطلب الآن», a trust strip. The merchant switches the template on for every product or for
-- the ones he marks. A shopper who arrives from an ad has no account, so the template stands
-- on guest checkout: it cannot be on while guest checkout is off.

ALTER TABLE stores
  ADD COLUMN product_landing_mode TEXT NOT NULL DEFAULT 'off',
  ADD CONSTRAINT stores_product_landing_mode_allowed
    CHECK (product_landing_mode IN ('off', 'all', 'selected')),
  ADD CONSTRAINT stores_product_landing_needs_guest_checkout
    CHECK (product_landing_mode = 'off' OR guest_checkout_enabled);

ALTER TABLE products ADD COLUMN landing_enabled BOOLEAN NOT NULL DEFAULT false;
