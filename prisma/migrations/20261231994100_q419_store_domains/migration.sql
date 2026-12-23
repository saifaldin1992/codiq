-- ق-419 — a name belongs to the store that PROVED it: several stores may ask for one name, and one
-- holds it. A connected name is read again every few hours, and let go after a week without its
-- records.
-- rollback: DROP INDEX store_domains_proven_key, store_domains_live_idx, store_domains_hostname_idx;
-- ALTER TABLE store_domains DROP COLUMN failing_since; then ADD CONSTRAINT
-- store_domains_hostname_key UNIQUE (hostname), after removing the unproven rows of a shared name.
ALTER TABLE store_domains DROP CONSTRAINT store_domains_hostname_key;
CREATE UNIQUE INDEX store_domains_proven_key ON store_domains (hostname)
  WHERE status IN ('pending_tls', 'active');
CREATE INDEX store_domains_hostname_idx ON store_domains (hostname);

-- Since when a held name's records are missing; NULL while they are in place.
ALTER TABLE store_domains ADD COLUMN failing_since timestamptz;
CREATE INDEX store_domains_live_idx ON store_domains (last_checked_at NULLS FIRST)
  WHERE status = 'active';

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('store.domain_failing', 'operational', 'ق-419: سجل ناقص في نطاق متجر يعمل: أي سجل، وحتى متى.', 120),
  ('store.domain_released', 'operational', 'ق-419: فُصل النطاق عن المتجر، ولماذا، وكيف يعود.', 120)
ON CONFLICT (event_type) DO NOTHING;
