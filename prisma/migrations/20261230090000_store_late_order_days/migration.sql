-- Ideas study ج-3, owner decision 2026-12-14: an order is LATE when it is not completed
-- within 3 days of being placed in Baghdad, or 5 days elsewhere, and the merchant can
-- change both. The home page's late-orders rate reads these two columns.
ALTER TABLE stores
  ADD COLUMN late_after_days_baghdad SMALLINT NOT NULL DEFAULT 3,
  ADD COLUMN late_after_days_other   SMALLINT NOT NULL DEFAULT 5,
  ADD CONSTRAINT stores_late_after_days CHECK (
    late_after_days_baghdad BETWEEN 1 AND 60 AND late_after_days_other BETWEEN 1 AND 60
  );
