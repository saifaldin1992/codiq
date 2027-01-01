SET lock_timeout = '5s';

-- ق-561 — the months of a payment bought at the price of the first hundred merchants' offer, and
-- that price. None on every other payment.
-- rollback: two columns the released code neither reads nor has to write.

ALTER TABLE subscription_payments
  ADD COLUMN offer_months SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN offer_price_iqd INTEGER;
ALTER TABLE subscription_payments
  ADD CONSTRAINT subscription_payments_offer CHECK (
    (offer_months = 0 AND offer_price_iqd IS NULL)
    OR (offer_months BETWEEN 1 AND months AND offer_price_iqd > 0 AND period_from IS NOT NULL));

-- The seats taken, read at every payment that may take one.
CREATE INDEX subscription_payments_offer_idx ON subscription_payments (merchant_id, paid_at)
  WHERE offer_months > 0;
