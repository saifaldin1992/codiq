-- Ideas study ع-6, owner decision 2026-12-14: an optional «campaign» tag on a store coupon,
-- read by the coupons-usage report only — it never changes what the coupon does at checkout.
-- Stored trimmed; an empty tag is NULL.
ALTER TABLE coupons
  ADD COLUMN campaign_tag TEXT,
  ADD CONSTRAINT coupons_campaign_tag CHECK (
    campaign_tag IS NULL
    OR (char_length(campaign_tag) BETWEEN 1 AND 40 AND campaign_tag = btrim(campaign_tag))
  );
