-- Owner's decision (2026-12-07): the market signs shoppers in with their phone
-- and a PASSWORD. No SMS or WhatsApp code: the platform has no such provider,
-- and none is planned. The email address is required, confirmed by a link
-- before the shopper may buy, and is how a forgotten password is recovered.
--
-- What the phone no longer proves: it was a code-verified number; now it is
-- whatever the shopper typed. Everything that leaned on «the phone is proven»
-- changes with this migration or with the code beside it (a store's customer
-- row is never claimed by phone, an address phone is not verified).

ALTER TABLE shoppers
  ADD COLUMN password_hash text,
  ADD COLUMN email_verified_at timestamptz(6);

-- One account per address: recovery mails a link to it, so two accounts on one
-- address would let either holder reset the other.
CREATE UNIQUE INDEX shoppers_email_key ON shoppers (email) WHERE email IS NOT NULL;

-- A confirmed address is an address the shopper has.
ALTER TABLE shoppers
  ADD CONSTRAINT shoppers_email_verified_has_email CHECK (email_verified_at IS NULL OR email IS NOT NULL);

-- The link that confirms an address: only its hash is kept, like a reset link.
CREATE TABLE shopper_email_confirmations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopper_id   uuid NOT NULL REFERENCES shoppers (id) ON DELETE CASCADE,
  email        text NOT NULL,
  token_hash   text NOT NULL UNIQUE,
  expires_at   timestamptz(6) NOT NULL,
  consumed_at  timestamptz(6),
  created_at   timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX shopper_email_confirmations_shopper_idx
  ON shopper_email_confirmations (shopper_id, created_at DESC);

-- A shopper may now recover a password, like every other identity.
ALTER TABLE password_reset_tokens DROP CONSTRAINT password_reset_tokens_identity_kind;
ALTER TABLE password_reset_tokens
  ADD CONSTRAINT password_reset_tokens_identity_kind CHECK (
    identity_kind IN ('platform_owner', 'platform_staff', 'merchant', 'staff', 'customer', 'shopper')
  );

-- The confirmation mail belongs to no store, like the reset mail.
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm'
    )
  );

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('shopper.email_confirm', 'operational', 'رابط تأكيد بريد المتسوّق في السوق — لا شراء قبل تأكيده.', -90)
ON CONFLICT (event_type) DO NOTHING;

-- The code challenges are gone with the codes.
DROP TABLE shopper_otp_challenges;

-- An address's phone is saved as typed (owner's decision, same day): the
-- column keeps the proof of rows proven by a code before today, and is empty
-- from now on.
ALTER TABLE shopper_addresses ALTER COLUMN phone_verified_at DROP NOT NULL;
