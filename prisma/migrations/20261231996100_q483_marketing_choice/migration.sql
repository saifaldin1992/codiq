-- ق-483 (الشغلة 36) — a customer stops a store's offers, or takes them back, from «تفضيلاتي». The
-- list of who asked for no marketing mail records where each asked: 'account' is that page.
--
-- rollback: UPDATE notification_unsubscribes SET source = 'link' WHERE source = 'account'; then the
-- old CHECK back in the same way.
SET lock_timeout = '5s';

ALTER TABLE notification_unsubscribes
  DROP CONSTRAINT notification_unsubscribes_source_check;
ALTER TABLE notification_unsubscribes
  ADD CONSTRAINT notification_unsubscribes_source_check
  CHECK (source IN ('link', 'complaint', 'owner', 'account')) NOT VALID;
ALTER TABLE notification_unsubscribes
  VALIDATE CONSTRAINT notification_unsubscribes_source_check;
