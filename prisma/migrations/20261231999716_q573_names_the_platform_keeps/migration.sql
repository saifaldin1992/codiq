-- ق-573 — two more names under the platform's domain are its own: `stores` and `send`. The same
-- list as services/reserved-slugs.ts. A store that carries one keeps its row (ق-416).
--
-- rollback: the released code reads the table and names no row of it.
SET lock_timeout = '5s';
INSERT INTO reserved_store_slugs (slug, reason) VALUES
  ('stores', 'platform surface'),
  ('send', 'infrastructure hostname')
ON CONFLICT (slug) DO NOTHING;
