-- Ideas study ح-1: the merchant may turn on a second factor (optional, unlike
-- platform staff). Same shape as the owner's (phase 19): the secret is an AEAD
-- envelope from the first write (purpose «merchant-totp»), the last accepted
-- step makes a code single-use, and recovery codes are bcrypt-hashed.
ALTER TABLE merchants
  ADD COLUMN totp_secret     TEXT,
  ADD COLUMN totp_enabled_at TIMESTAMPTZ(6),
  ADD COLUMN totp_last_step  BIGINT;
ALTER TABLE merchants ADD CONSTRAINT merchants_totp_ck
  CHECK (totp_enabled_at IS NULL OR totp_secret IS NOT NULL);

CREATE TABLE merchant_recovery_codes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,
  used_at     TIMESTAMPTZ(6),
  created_at  TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);
CREATE INDEX merchant_recovery_codes_unused_idx
  ON merchant_recovery_codes (merchant_id) WHERE used_at IS NULL;
