-- ق-401 — a settlement sums a whole period, so it is not bound by what one order may hold.
--
-- 1. The points half is SIGNED. A settlement is «completions less reversals»; in a period where the
--    points on returned orders outweigh the points on new ones the sum is below zero, and that is
--    the right number. The check that demanded «zero or more» is removed.
-- 2. The sums are bigint: one order fits an int4 (2.1 billion dinars), a period of them may not.
--
-- The payout is GENERATED from the other columns, so it is rebuilt around the type change.
-- rollback: the released code reads the same names and gets the same numbers — a value an int4 can
-- hold reads as Int from a bigint column — and never writes net_payout_iqd, which stays generated.
ALTER TABLE "settlements" DROP CONSTRAINT "settlements_loyalty_discount_ck";
ALTER TABLE "settlements" DROP COLUMN "net_payout_iqd";
ALTER TABLE "settlements"
  ALTER COLUMN "subtotal_iqd" TYPE bigint,
  ALTER COLUMN "delivery_fee_iqd" TYPE bigint,
  ALTER COLUMN "commission_iqd" TYPE bigint,
  ALTER COLUMN "loyalty_discount_iqd" TYPE bigint,
  ALTER COLUMN "received_by_merchant_iqd" TYPE bigint;
ALTER TABLE "settlements" ADD COLUMN "net_payout_iqd" bigint GENERATED ALWAYS AS (
  "subtotal_iqd" + "delivery_fee_iqd" - COALESCE("loyalty_discount_iqd", 0)
    - "received_by_merchant_iqd" - "commission_iqd"
) STORED;
