-- Decision ق-316 (ideas study ت-6): an optional birthday the customer gives in his account. The
-- merchant sees it in his customer directory and acts on it himself; nothing is sent for it
-- automatically (occasion coupons stay under ق-60). A date only — no time, no time zone.
ALTER TABLE customers ADD COLUMN birth_date DATE;
ALTER TABLE customers ADD CONSTRAINT customers_birth_date_plausible
  CHECK (birth_date IS NULL OR birth_date >= DATE '1900-01-01');
