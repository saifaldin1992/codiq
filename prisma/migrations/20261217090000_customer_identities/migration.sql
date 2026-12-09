-- Phase 32 (ق-270, second slice): the seed of a customer identity across stores.
--
-- One row per normalised phone on the whole platform. Every store keeps its own
-- `customers` row exactly as before — password, name, orders, block — and gains
-- only a pointer to the identity its phone belongs to. Nothing is merged and no
-- store reads another's row: the identity is an internal join key for the
-- platform (fraud signals, a future "one account everywhere"), never a field any
-- route returns.
--
-- The pointer is maintained HERE, by a trigger, not by the four creation paths
-- (registration, guest checkout, market checkout, manual creation): a path added
-- tomorrow cannot forget it, and code cannot point a row at somebody else's
-- identity — any write is recomputed from the row's own phone.
--
-- A phone is linked whether or not it was verified. That is deliberate for a
-- SEED: the identity grants nothing. Whatever later grants something across
-- stores must require phone_verified_at, and say so in its own decision.

BEGIN;

CREATE TABLE customer_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_normalized TEXT NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT customer_identities_phone_format CHECK (phone_normalized ~ '^\+[1-9][0-9]{7,14}$')
);
-- The name avoids «phone_normalized»: the P2002 map in http/errors.ts keys on
-- that substring (see 20260829090000). The trigger uses ON CONFLICT, so this
-- index never surfaces as an error anyway.
CREATE UNIQUE INDEX customer_identities_phone_uq ON customer_identities (phone_normalized);

ALTER TABLE customers
  ADD COLUMN identity_id UUID REFERENCES customer_identities (id) ON DELETE RESTRICT;
CREATE INDEX customers_identity_idx ON customers (identity_id) WHERE identity_id IS NOT NULL;

CREATE FUNCTION codiq_customer_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.phone_normalized IS NULL THEN
    NEW.identity_id := NULL;
    RETURN NEW;
  END IF;
  INSERT INTO customer_identities (phone_normalized)
    VALUES (NEW.phone_normalized)
    ON CONFLICT (phone_normalized) DO NOTHING;
  SELECT id INTO NEW.identity_id
    FROM customer_identities
   WHERE phone_normalized = NEW.phone_normalized;
  RETURN NEW;
END
$$;

CREATE TRIGGER customers_identity
  BEFORE INSERT OR UPDATE OF phone_normalized, identity_id ON customers
  FOR EACH ROW EXECUTE FUNCTION codiq_customer_identity();

-- Backfill: every existing customer with a phone.
INSERT INTO customer_identities (phone_normalized)
  SELECT DISTINCT phone_normalized FROM customers WHERE phone_normalized IS NOT NULL
  ON CONFLICT (phone_normalized) DO NOTHING;
UPDATE customers c
   SET identity_id = i.id
  FROM customer_identities i
 WHERE i.phone_normalized = c.phone_normalized;

COMMIT;
