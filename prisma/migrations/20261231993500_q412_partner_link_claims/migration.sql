-- ق-412 — a payment link being handled says since when and for which payment, so an interrupted one
-- is picked up again and ends in the same order.
ALTER TABLE "checkout_tokens"
  ADD COLUMN "claimed_at" timestamptz(3),
  ADD COLUMN "payment_ref" text;
ALTER TABLE "checkout_tokens" ADD CONSTRAINT "checkout_tokens_payment_ref_length"
  CHECK (char_length("payment_ref") BETWEEN 1 AND 120);
CREATE INDEX "checkout_tokens_in_hand_idx" ON "checkout_tokens" ("claimed_at")
  WHERE "status" = 'using';
