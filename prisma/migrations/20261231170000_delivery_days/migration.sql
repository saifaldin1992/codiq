-- Ideas study ج-7: how long delivery takes to each governorate, «يصلك خلال ١–٣ أيّام».
-- Both ends or neither; never backwards; at most thirty days.
ALTER TABLE "delivery_rates"
  ADD COLUMN "min_days" SMALLINT,
  ADD COLUMN "max_days" SMALLINT,
  ADD CONSTRAINT "delivery_rates_days_window" CHECK (
    ("min_days" IS NULL AND "max_days" IS NULL)
    OR ("min_days" >= 0 AND "max_days" >= "min_days" AND "max_days" <= 30)
  );
