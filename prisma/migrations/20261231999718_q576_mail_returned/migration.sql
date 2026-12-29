-- ق-576 — a message keeps the number its carrier gave it, and marketing leaves after all the rest.
--
-- provider_message_id   Resend's own number for the message, by which it says what became of it.
-- priority              marketing at 1000 and above, everything else below it.
--
-- rollback: the released code does not know the column, and reads the priorities as they are.
SET lock_timeout = '5s';
ALTER TABLE notification_outbox ADD COLUMN provider_message_id text;
CREATE UNIQUE INDEX notification_outbox_provider_message ON notification_outbox (provider_message_id);

UPDATE notification_event_kinds SET priority = 1000 WHERE kind = 'marketing';
ALTER TABLE notification_event_kinds ADD CONSTRAINT notification_event_kinds_marketing_last
  CHECK ((kind = 'marketing') = (priority >= 1000));
