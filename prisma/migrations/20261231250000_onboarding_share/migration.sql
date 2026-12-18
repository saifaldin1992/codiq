-- ع-8 — the first path gains a sixth step: «شارك رابط متجرك».
--
-- Like the preview, sharing leaves no trace anywhere else in the database, so it is
-- the third onboarding fact that has to be recorded rather than derived.
--
-- ⚠️ THE BACKFILL IS THE POINT OF THIS FILE. The card hides itself once every step
-- is done, and a merchant who finished the five steps of PG-8 never had to press
-- «إخفاء». Adding a step would otherwise bring the card back for exactly the
-- merchants who completed it — the «a path that returns» the PG-8 comment forbids.
-- So every store whose five steps were complete when this ran counts as having
-- shared: the conditions below are the same ones merchant-onboarding.service.ts
-- reads, one for one.

ALTER TABLE stores ADD COLUMN onboarding_shared_at TIMESTAMPTZ(6);

UPDATE stores s
   SET onboarding_shared_at = now()
 WHERE s.onboarding_dismissed_at IS NULL
   AND s.is_active
   AND s.onboarding_preview_seen_at IS NOT NULL
   AND EXISTS (SELECT 1 FROM products p WHERE p.store_id = s.id AND p.deleted_at IS NULL)
   AND EXISTS (SELECT 1 FROM product_images i WHERE i.store_id = s.id)
   AND EXISTS (SELECT 1 FROM delivery_rates r WHERE r.store_id = s.id AND r.is_enabled);
