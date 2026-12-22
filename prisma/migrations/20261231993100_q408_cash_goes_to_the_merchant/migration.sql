-- ق-408 — the cash of a delivered order goes from the courier to the merchant; Codiq never holds it.
--
-- 1. A ledger entry names its merchant. The store named him already, one join away; the entry is a
--    record, so it carries him itself. Filled for the entries that exist, and by a trigger for a
--    writer that does not name him.
-- 2. `received_by_merchant_iqd` is every dinar of the order that reached him without passing
--    through Codiq: the cash at the door, a transfer to his own account, what he took beforehand.
--    Only what a market card, a lender or the partner app paid is left out — Codiq holds that.
--    Entries whose completion no settlement has closed yet are written the same way; a settled
--    period stays as it was settled.
-- 3. A delivered order is a paid order.
-- rollback: an insert that does not name the merchant is filled by the trigger below.
ALTER TABLE "ledger_entries" ADD COLUMN "merchant_id" uuid;
ALTER TABLE "ledger_entries" DISABLE TRIGGER "ledger_entries_immutable";

UPDATE "ledger_entries" l SET "merchant_id" = s."merchant_id"
  FROM "stores" s WHERE s."id" = l."store_id";

UPDATE "ledger_entries" l
   SET "received_by_merchant_iqd" = CASE o."payment_method_code"
         WHEN 'market_card' THEN 0
         WHEN 'market_partner' THEN 0
         WHEN 'market_instalments' THEN l."delivery_fee_iqd"
         ELSE GREATEST(0, l."subtotal_iqd" + l."delivery_fee_iqd"
                          - COALESCE(l."loyalty_discount_iqd", 0) - l."platform_discount_iqd")
       END
  FROM "store_orders" o, "ledger_entries" c
 WHERE o."id" = l."order_id"
   AND c."order_id" = l."order_id" AND c."entry_type" = 'order_completed'
   AND c."created_at" > COALESCE((SELECT max(st."period_to") FROM "settlements" st
                                   WHERE st."merchant_id" = c."merchant_id"), '-infinity');

ALTER TABLE "ledger_entries" ENABLE TRIGGER "ledger_entries_immutable";
ALTER TABLE "ledger_entries" ALTER COLUMN "merchant_id" SET NOT NULL;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_merchant_id_fkey"
  FOREIGN KEY ("merchant_id") REFERENCES "merchants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ledger_entries_merchant_created_idx"
  ON "ledger_entries" ("merchant_id", "created_at" DESC, "id");

CREATE FUNCTION codiq_ledger_entry_merchant() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  owner uuid;
BEGIN
  SELECT s.merchant_id INTO owner FROM stores s WHERE s.id = NEW.store_id;
  IF NEW.merchant_id IS NULL THEN
    NEW.merchant_id := owner;
  ELSIF NEW.merchant_id IS DISTINCT FROM owner THEN
    RAISE EXCEPTION 'CODIQ_LEDGER_ENTRY_MERCHANT: the entry names merchant %, its store belongs to %',
      NEW.merchant_id, owner USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ledger_entries_merchant
  BEFORE INSERT ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION codiq_ledger_entry_merchant();

-- The first settlement still covers the merchant's oldest entry; the entry now says whose it is.
CREATE OR REPLACE FUNCTION codiq_guard_settlement_contiguous() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  previous_to timestamptz;
  earliest_entry timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('codiq_settlement:' || NEW.merchant_id::text));

  SELECT max(period_to) INTO previous_to
  FROM settlements
  WHERE merchant_id = NEW.merchant_id AND id <> NEW.id;

  IF previous_to IS NOT NULL THEN
    IF NEW.period_from > previous_to THEN
      RAISE EXCEPTION 'codiq ق-233: settlement period_from % must equal the previous period_to % for merchant % — a gap between settlements is money on no screen at all', NEW.period_from, previous_to, NEW.merchant_id
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT min(l.created_at) INTO earliest_entry
  FROM ledger_entries l
  WHERE l.merchant_id = NEW.merchant_id;

  IF earliest_entry IS NOT NULL AND NEW.period_from > earliest_entry THEN
    RAISE EXCEPTION 'codiq ق-233: first settlement period_from % is after the merchant''s earliest ledger entry % — those entries would be paid by no settlement ever', NEW.period_from, earliest_entry
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END $$;

UPDATE "store_orders" SET "payment_status" = 'paid'
 WHERE "status" = 'completed'
   AND "payment_status" IN ('unpaid', 'partially_paid', 'awaiting_transfer');

COMMENT ON COLUMN "ledger_entries"."received_by_merchant_iqd" IS
  'ق-408: what reached the merchant without passing through Codiq — cash at the door, transfers to him, what he took beforehand.';
