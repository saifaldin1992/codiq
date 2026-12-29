-- ق-569 — the address of a store's product file for Meta and TikTok ends in a key of its own, made
-- when the merchant asks for the link and never changed, because he pastes it there once.
--
-- rollback: the released code does not name the column.
SET lock_timeout = '5s';

ALTER TABLE store_marketing_settings ADD COLUMN ads_catalog_key TEXT
  CONSTRAINT store_marketing_settings_ads_catalog_key CHECK (length(ads_catalog_key) >= 24);

-- Closed to every store until the first file in dinars has been read by the ad platforms: the
-- platform's owner opens it for the store that tries it, then for all.
INSERT INTO capabilities (service_id, code, name, description, state, sort_order)
SELECT id, 'marketing.ads_catalog', 'ملف المنتجات للإعلانات',
       'ملف بمنتجات المتجر تقرؤه Meta وTikTok كل ساعة.', 'coming_soon', 15
FROM services WHERE code = 'marketing'
ON CONFLICT (code) DO NOTHING;
