-- ق-509 (الشغلة 109) — «هوية متجري»: the picture a merchant chose for his store on a phone's home
-- screen. Without one the icon is made from the store's logo and colour.
--
-- rollback: added. The released code never reads these columns.
SET lock_timeout = '5s';

ALTER TABLE stores
  ADD COLUMN app_icon_object_key   TEXT,
  ADD COLUMN app_icon_content_type TEXT,
  ADD COLUMN app_icon_byte_size    INTEGER,
  ADD CONSTRAINT stores_app_icon_complete CHECK (
    (app_icon_object_key IS NULL AND app_icon_content_type IS NULL AND app_icon_byte_size IS NULL)
    OR (app_icon_object_key IS NOT NULL AND app_icon_content_type IS NOT NULL
        AND app_icon_byte_size > 0)) NOT VALID;
ALTER TABLE stores VALIDATE CONSTRAINT stores_app_icon_complete;
