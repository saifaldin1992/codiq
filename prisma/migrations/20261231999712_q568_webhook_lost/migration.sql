-- ق-568 — an address is stopped when three messages in a row are lost, not one: the count of those
-- lost since something last reached it. And the kind of the mail that tells its merchant.
--
-- rollback: the released code does not name the column, and its default holds.
SET lock_timeout = '5s';

ALTER TABLE store_webhooks ADD COLUMN lost_in_a_row SMALLINT NOT NULL DEFAULT 0
  CONSTRAINT store_webhooks_lost_in_a_row CHECK (lost_in_a_row >= 0);

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('store.webhook_stopped', 'operational',
   'ق-568: رابط إشعار توقف لأن نظام المتجر لم يستقبل ثلاث رسائل متتالية.', 100);
