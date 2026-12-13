-- Ideas study ك-2: a variant may carry a colour swatch, which the product page draws as a
-- circle on its picker button. Null means no swatch (the plain text button, as before). The
-- application stores it lower-case; the database holds the shape.
ALTER TABLE product_variants
  ADD COLUMN swatch text NULL,
  ADD CONSTRAINT product_variants_swatch_hex CHECK (swatch IS NULL OR swatch ~ '^#[0-9a-f]{6}$');
