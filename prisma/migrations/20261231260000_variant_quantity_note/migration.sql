-- Ideas study ع-9: a variant may carry a short quantity note («5×5 مل», «علبة 12 قطعة»), shown
-- under its name on the product page. Null means none; the application trims it and stores an
-- empty note as null, so the database holds 1..40 characters.
ALTER TABLE product_variants
  ADD COLUMN quantity_note text NULL,
  ADD CONSTRAINT product_variants_quantity_note_len
    CHECK (quantity_note IS NULL OR char_length(quantity_note) BETWEEN 1 AND 40);
