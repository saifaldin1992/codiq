-- ق-551 — the outbox carries WhatsApp messages too, each to a number with its country's code. The
-- platform's switch for them is written here, off.
--
-- rollback: the released code writes no row of this channel and knows no switch of this name;
-- every row it wrote passes the new checks.
SET lock_timeout = '5s';

ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_channel;
ALTER TABLE notification_outbox ADD CONSTRAINT notification_outbox_channel
  CHECK (channel IN ('email', 'sms', 'whatsapp')) NOT VALID;
ALTER TABLE notification_outbox VALIDATE CONSTRAINT notification_outbox_channel;

ALTER TABLE notification_outbox ADD CONSTRAINT notification_outbox_whatsapp_number
  CHECK (channel <> 'whatsapp' OR recipient IS NULL OR recipient ~ '^\+[1-9][0-9]{7,14}$') NOT VALID;
ALTER TABLE notification_outbox VALIDATE CONSTRAINT notification_outbox_whatsapp_number;

INSERT INTO feature_flags (code, description, enabled_default)
VALUES ('whatsapp_messages', 'رسائل واتساب من رقم المنصة', false)
ON CONFLICT (code) DO NOTHING;
