-- Ideas study م-2: the store's own colour and font. NULL colour is the platform's own blue; the
-- client derives every shade from the one colour (shared/storefront/theme.ts). The font is one of
-- the families the storefront knows how to load — the same list as STORE_FONTS.
ALTER TABLE stores
  ADD COLUMN theme_accent text NULL,
  ADD COLUMN theme_font text NOT NULL DEFAULT 'rubik',
  ADD CONSTRAINT stores_theme_accent_shape CHECK (theme_accent ~ '^#[0-9a-f]{6}$'),
  ADD CONSTRAINT stores_theme_font_known
    CHECK (theme_font IN ('rubik', 'cairo', 'tajawal', 'almarai'));
