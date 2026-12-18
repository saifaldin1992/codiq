-- Ideas study ع-14: the short survey before signup. Where the merchant sells today (any of a
-- fixed set; empty = not answered) and the orders a month (one band; null = not answered), kept
-- on the merchant for the platform owner. The business type goes to stores.business_type (ل-7).
ALTER TABLE merchants
  ADD COLUMN signup_channels text[] NOT NULL DEFAULT '{}',
  ADD COLUMN signup_monthly_orders text NULL,
  ADD CONSTRAINT merchants_signup_channels_known CHECK (
    signup_channels <@ ARRAY['instagram','facebook','tiktok','whatsapp','shop','platform','nowhere']::text[]
  ),
  ADD CONSTRAINT merchants_signup_monthly_orders_known CHECK (
    signup_monthly_orders IS NULL OR signup_monthly_orders IN ('none','1-50','51-300','300+')
  );
