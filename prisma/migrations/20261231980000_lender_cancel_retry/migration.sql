-- ق-348: a plan let go here while the lender was unreachable is OWED a cancellation there.
-- Additive and nullable: existing rows owe nothing.
ALTER TABLE "market_payments"
  ADD COLUMN "lender_cancel_due_at" TIMESTAMPTZ(6),
  ADD COLUMN "lender_cancel_attempts" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "market_payments"
  ADD CONSTRAINT "market_payments_lender_cancel_attempts_check" CHECK ("lender_cancel_attempts" >= 0);

CREATE INDEX "market_payments_lender_cancel_due_idx"
  ON "market_payments" ("lender_cancel_due_at")
  WHERE "lender_cancel_due_at" IS NOT NULL;
