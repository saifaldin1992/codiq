-- Ideas study ت-3: the Snap Pixel joins Meta, TikTok and GA4. The id is a UUID; the service
-- refuses any other shape (the injection wall of D-26), and the column says so too.
ALTER TABLE store_marketing_settings ADD COLUMN snap_pixel_id TEXT;
ALTER TABLE store_marketing_settings ADD CONSTRAINT store_marketing_settings_snap_pixel_id_format
  CHECK (snap_pixel_id IS NULL OR snap_pixel_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
COMMENT ON COLUMN store_marketing_settings.snap_pixel_id IS
  'ت-3: the Snap Pixel id (a lowercase UUID). Loaded on the storefront only, and only after the shopper consents (ح-5).';
