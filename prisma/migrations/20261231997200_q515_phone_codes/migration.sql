-- ق-515 (الشغلة 43، ق-388) — a phone number is confirmed by a code before its first order: once in
-- each store on the same device, once in the market. An order that passed without one says so, and
-- the number's owner may say it is not his.
--
-- Three new tables and one nullable column. `order_phone_checks` is a table of its own, not a
-- column of `store_orders`: the customer's page is built from that row, and this is the store's
-- note. An order without a row was placed while no code was asked for.
--
-- rollback: the released code names none of this and writes every row as before.
SET lock_timeout = '5s';

CREATE TABLE phone_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES stores(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  channel text NOT NULL,
  destination text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  failed_at timestamptz(3),
  consumed_at timestamptz(3),
  expires_at timestamptz(3) NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT phone_codes_purpose CHECK (purpose IN ('order')),
  CONSTRAINT phone_codes_channel CHECK (channel IN ('whatsapp', 'sms')),
  CONSTRAINT phone_codes_attempts CHECK (attempts BETWEEN 0 AND 5),
  CONSTRAINT phone_codes_hash CHECK (code_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX phone_codes_destination_idx ON phone_codes(destination, store_id, created_at DESC);
CREATE INDEX phone_codes_created_idx ON phone_codes(created_at);
CREATE INDEX phone_codes_store_idx ON phone_codes(store_id);

CREATE TABLE verified_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  phone_normalized text NOT NULL,
  device_hash text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  last_used_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT verified_devices_hash CHECK (device_hash ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX verified_devices_once
  ON verified_devices(store_id, phone_normalized, device_hash);
CREATE INDEX verified_devices_used_idx ON verified_devices(last_used_at);

CREATE TABLE order_phone_checks (
  order_id uuid PRIMARY KEY,
  store_id uuid NOT NULL,
  result text NOT NULL,
  disputed_at timestamptz(3),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT order_phone_checks_result CHECK (result IN ('confirmed', 'unconfirmed')),
  CONSTRAINT order_phone_checks_dispute
    CHECK (disputed_at IS NULL OR result = 'unconfirmed'),
  CONSTRAINT order_phone_checks_order_store_fk FOREIGN KEY (order_id, store_id)
    REFERENCES store_orders(id, store_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX order_phone_checks_order_store ON order_phone_checks(order_id, store_id);

ALTER TABLE shoppers ADD COLUMN phone_verified_at timestamptz(3);
