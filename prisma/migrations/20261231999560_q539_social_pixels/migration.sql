-- ق-539 (ق-399) — the ad pixels are two features now: Meta and TikTok from «الأساسية» up, Snap and
-- Google from «النمو» as before. Published terms are immutable (phase 30): the four plans get a
-- new version, and terms from before it read the new code as they read `integrations`.
--
-- rollback: a feature code the released code never reads.
SET lock_timeout = '5s';

ALTER TABLE plan_features DROP CONSTRAINT plan_features_code;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_code CHECK (feature_code IN (
  'max_stores',
  'max_products',
  'max_staff',
  'max_monthly_orders',
  'max_image_storage_mb',
  'max_monthly_codes',
  'custom_domain',
  'custom_roles',
  'bundles',
  'social_pixels',
  'integrations',
  'api_keys',
  'webhooks',
  'customer_reliability'
));
ALTER TABLE plan_features DROP CONSTRAINT plan_features_switch_value;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_switch_value CHECK (
  feature_code NOT IN (
    'custom_domain',
    'custom_roles',
    'bundles',
    'social_pixels',
    'integrations',
    'api_keys',
    'webhooks',
    'customer_reliability'
  )
  OR limit_value IN (0, 1)
);

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, 'social_pixels', n.is_open
  FROM plans p
  JOIN (VALUES ('free', 0), ('starter', 1), ('growth', 1), ('pro', 1)) AS n(code, is_open)
    ON n.code = p.code
ON CONFLICT (plan_id, feature_code) DO NOTHING;

-- A plan of the owner's own says of the two what it said of the one.
INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT plan_id, 'social_pixels', limit_value FROM plan_features WHERE feature_code = 'integrations'
ON CONFLICT (plan_id, feature_code) DO NOTHING;

INSERT INTO plan_versions (plan_id, version, monthly_price_iqd, commission_bps, limits)
SELECT p.id,
       COALESCE((SELECT max(v.version) FROM plan_versions v WHERE v.plan_id = p.id), 0) + 1,
       p.monthly_price_iqd,
       p.commission_bps,
       COALESCE((SELECT jsonb_object_agg(f.feature_code, f.limit_value)
                   FROM plan_features f WHERE f.plan_id = p.id), '{}'::jsonb)
  FROM plans p
 WHERE p.code IN ('free', 'starter', 'growth', 'pro');

-- ق-511: a merchant whose pixels already have a last day keeps that day for all four of them.
UPDATE merchant_subscriptions
   SET features_stopping =
         features_stopping || jsonb_build_object('social_pixels', features_stopping -> 'integrations')
 WHERE features_stopping ? 'integrations'
   AND NOT features_stopping ? 'social_pixels';
