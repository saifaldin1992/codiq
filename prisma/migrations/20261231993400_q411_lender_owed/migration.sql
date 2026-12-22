-- ق-411 — a returned plan waits as «adjusting» until the lender confirms the change.
--
-- «adjusting» keeps the day the plan was approved, like «approved» before it and «adjusted» after.
-- What is owed to the lender, and when it is said again, is in the ق-348 columns.
-- rollback: no row holds the new value before this version runs; put back the two old checks.
ALTER TABLE "market_payments" DROP CONSTRAINT "market_payments_status_known";
ALTER TABLE "market_payments" ADD CONSTRAINT "market_payments_status_known" CHECK ("status" IN
  ('pending', 'code_sent', 'paid', 'approved', 'failed', 'expired', 'cancelled', 'refunded',
   'adjusting', 'adjusted'));
ALTER TABLE "market_payments" DROP CONSTRAINT "market_payments_paid_dated";
ALTER TABLE "market_payments" ADD CONSTRAINT "market_payments_paid_dated" CHECK (
  ("status" IN ('paid', 'approved', 'refunded', 'adjusting', 'adjusted')) = ("paid_at" IS NOT NULL));
