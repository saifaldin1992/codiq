-- ق-519 (الشغلة 114، ق-448) — a store's customer signs in by a code to his number or his email.
--
-- When an address was confirmed; a code by email beside the two by phone; what a code is for; and
-- the line a sign-in's code writes on the merchant's credit.
--
-- rollback: the released code never reads the new column and writes only values the earlier lists
-- hold; the rows added under the new ones are read as they are.
SET lock_timeout = '5s';

ALTER TABLE customers ADD COLUMN email_verified_at timestamptz(6);

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('customer.email_code', 'operational', 'ق-519: رمز يدخل به زبون المتجر، أو يؤكّد به بريده.', -100);

ALTER TABLE phone_codes DROP CONSTRAINT phone_codes_purpose;
ALTER TABLE phone_codes ADD CONSTRAINT phone_codes_purpose
  CHECK (purpose IN ('order', 'recover', 'sign_in', 'confirm_email'));
ALTER TABLE phone_codes DROP CONSTRAINT phone_codes_channel;
ALTER TABLE phone_codes ADD CONSTRAINT phone_codes_channel
  CHECK (channel IN ('whatsapp', 'sms', 'email'));

ALTER TABLE message_credit_entries DROP CONSTRAINT message_credit_entries_kind;
ALTER TABLE message_credit_entries ADD CONSTRAINT message_credit_entries_kind
  CHECK (kind IN ('order_code', 'sign_in_code', 'topup', 'returned'));
