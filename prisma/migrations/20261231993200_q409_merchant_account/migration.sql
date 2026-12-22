-- ق-409 — the account between Codiq and a merchant.
--
-- A settlement closes a period; what it comes to, in either direction, stays on the account until
-- it is paid. So every payment between the two is written down — how much, how, when and by whom —
-- and each settlement opens with the balance the account stood at. Above zero Codiq owes him;
-- below zero he owes Codiq.
CREATE TABLE "merchant_payments" (
  "id"                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "merchant_id"          uuid NOT NULL REFERENCES "merchants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "direction"            text NOT NULL,
  "amount_iqd"           bigint NOT NULL,
  "method"               text NOT NULL,
  "paid_at"              timestamptz(3) NOT NULL,
  "reference"            text,
  "note"                 text,
  "request_id"           uuid NOT NULL,
  "corrects_id"          uuid REFERENCES "merchant_payments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "platform_owner_id"    uuid REFERENCES "platform_owners" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "recorded_by_staff_id" uuid REFERENCES "platform_staff" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "recorded_by_label"    text NOT NULL,
  "created_at"           timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT "merchant_payments_direction" CHECK ("direction" IN ('from_merchant', 'to_merchant')),
  CONSTRAINT "merchant_payments_amount" CHECK ("amount_iqd" > 0),
  CONSTRAINT "merchant_payments_method" CHECK ("method" IN
    ('cash', 'zaincash', 'asiahawala', 'fib', 'qicard', 'bank_transfer', 'other')),
  CONSTRAINT "merchant_payments_reference" CHECK (char_length("reference") BETWEEN 1 AND 120),
  CONSTRAINT "merchant_payments_note" CHECK (char_length("note") BETWEEN 1 AND 300),
  CONSTRAINT "merchant_payments_recorded_by_one_of"
    CHECK (num_nonnulls("platform_owner_id", "recorded_by_staff_id") = 1)
);
-- One press of the button is one payment, and a payment is corrected once.
CREATE UNIQUE INDEX "merchant_payments_request_once" ON "merchant_payments" ("merchant_id", "request_id");
CREATE UNIQUE INDEX "merchant_payments_corrected_once" ON "merchant_payments" ("corrects_id");
CREATE INDEX "merchant_payments_merchant_created_idx"
  ON "merchant_payments" ("merchant_id", "created_at" DESC, "id" DESC);
CREATE INDEX "merchant_payments_platform_owner_idx" ON "merchant_payments" ("platform_owner_id");
CREATE INDEX "merchant_payments_recorded_by_staff_idx" ON "merchant_payments" ("recorded_by_staff_id");
CREATE TRIGGER merchant_payments_append_only BEFORE UPDATE OR DELETE ON "merchant_payments"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();

-- A correction is the same money the other way, on the same merchant's account.
CREATE FUNCTION codiq_merchant_payment_correction() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original merchant_payments%ROWTYPE;
BEGIN
  IF NEW.corrects_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO original FROM merchant_payments WHERE id = NEW.corrects_id;
  IF original.corrects_id IS NOT NULL OR original.merchant_id <> NEW.merchant_id
     OR original.amount_iqd <> NEW.amount_iqd OR original.direction = NEW.direction THEN
    RAISE EXCEPTION 'CODIQ_PAYMENT_CORRECTION: a correction returns the same amount of a payment of the same merchant'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER merchant_payments_correction BEFORE INSERT ON "merchant_payments"
  FOR EACH ROW EXECUTE FUNCTION codiq_merchant_payment_correction();

-- A settlement recorded until now was the transfer of its own amount; it is written as one.
INSERT INTO "merchant_payments"
  ("merchant_id", "direction", "amount_iqd", "method", "paid_at", "note", "request_id",
   "platform_owner_id", "recorded_by_staff_id", "recorded_by_label", "created_at")
SELECT "merchant_id", 'to_merchant', "net_payout_iqd", 'other', "created_at",
       'سُجّلت مع التسوية نفسها.', "id",
       "platform_owner_id",
       CASE WHEN "platform_owner_id" IS NULL THEN "settled_by_staff_id" END,
       COALESCE("settled_by_label", 'مالك المنصّة'), "created_at"
  FROM "settlements" WHERE "net_payout_iqd" > 0;

-- What the account stands at: every closed period, and every payment since.
CREATE FUNCTION codiq_merchant_balance(merchant uuid) RETURNS bigint
LANGUAGE sql STABLE AS $$
  SELECT COALESCE((SELECT sum(s.net_payout_iqd) FROM settlements s WHERE s.merchant_id = merchant), 0)::bigint
       + COALESCE((SELECT sum(CASE p.direction WHEN 'from_merchant' THEN p.amount_iqd ELSE -p.amount_iqd END)
                     FROM merchant_payments p WHERE p.merchant_id = merchant), 0)::bigint
$$;

-- The opening balance is written by the database, whoever writes the settlement.
ALTER TABLE "settlements"
  ADD COLUMN "opening_balance_iqd" bigint NOT NULL DEFAULT 0;
ALTER TABLE "settlements"
  ADD COLUMN "closing_balance_iqd" bigint GENERATED ALWAYS AS (
    "opening_balance_iqd" + "subtotal_iqd" + "delivery_fee_iqd" - COALESCE("loyalty_discount_iqd", 0)
      - "received_by_merchant_iqd" - "commission_iqd"
  ) STORED;
CREATE FUNCTION codiq_settlement_opening_balance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.opening_balance_iqd := codiq_merchant_balance(NEW.merchant_id);
  RETURN NEW;
END $$;
-- After «settlements_contiguous» in name order, so it reads under that trigger's lock.
CREATE TRIGGER settlements_opening_balance BEFORE INSERT ON "settlements"
  FOR EACH ROW EXECUTE FUNCTION codiq_settlement_opening_balance();

COMMENT ON COLUMN "settlements"."net_payout_iqd" IS
  'What the period comes to = subtotal + delivery − loyalty points − reached the merchant directly − commission. Above zero Codiq owes the merchant; below zero he owes Codiq (same formula as netPayout in finance/account.ts).';
