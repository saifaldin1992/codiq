-- ق-405 — a merchant's subscription ends after it starts. (One cancelled the moment it began ends
-- where it started; one with no end runs on.)
ALTER TABLE "merchant_subscriptions" ADD CONSTRAINT "merchant_subscriptions_ends_after_start"
  CHECK ("ends_at" IS NULL OR "ends_at" >= "started_at");
