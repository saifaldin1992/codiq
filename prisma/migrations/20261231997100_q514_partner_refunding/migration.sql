SET lock_timeout = '5s';

-- ق-514 — money a partner is asked to give back waits as «refunding» until the partner says it did.
--
-- «refunding» keeps the day it was paid, like «paid» before it and «refunded» after.
-- rollback: no row holds the new value while the partner is off; put back the two old checks.
ALTER TABLE "market_payments" DROP CONSTRAINT "market_payments_status_known";
ALTER TABLE "market_payments" ADD CONSTRAINT "market_payments_status_known" CHECK ("status" IN
  ('pending', 'code_sent', 'paid', 'approved', 'failed', 'expired', 'cancelled', 'refunding',
   'refunded', 'adjusting', 'adjusted'));
ALTER TABLE "market_payments" DROP CONSTRAINT "market_payments_paid_dated";
ALTER TABLE "market_payments" ADD CONSTRAINT "market_payments_paid_dated" CHECK (
  ("status" IN ('paid', 'approved', 'refunding', 'refunded', 'adjusting', 'adjusted'))
    = ("paid_at" IS NOT NULL));
