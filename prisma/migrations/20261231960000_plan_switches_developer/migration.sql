-- ق-342 — the owner's decision: API keys and webhooks are opened by chosen plans, not every plan.
-- Two switches join the four of ل-13 (20261231140000_plan_switches), the same way: 1 opens,
-- 0 locks, in «النمو» and «الاحتراف» (and the trial, which is «النمو») and not in «مجّانيّ» or
-- «المبتدئ». Every value stays the owner's to change on his plans screen.
--
-- Published terms are immutable (phase 30): each plan gets a NEW version carrying the switches.
-- A merchant already subscribed stays on the version he subscribed under, which does not mention
-- them — terms that do not mention a switch leave it open — so nothing he set up closes until he
-- renews. A lock refuses making a key or adding a webhook; keys and webhooks he has keep working.

ALTER TABLE plan_features DROP CONSTRAINT plan_features_code;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_code CHECK (feature_code IN (
  'max_stores',
  'max_products',
  'max_staff',
  'max_monthly_orders',
  'max_image_storage_mb',
  'custom_domain',
  'custom_roles',
  'bundles',
  'integrations',
  'api_keys',
  'webhooks'
));
ALTER TABLE plan_features DROP CONSTRAINT plan_features_switch_value;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_switch_value CHECK (
  feature_code NOT IN ('custom_domain', 'custom_roles', 'bundles', 'integrations', 'api_keys', 'webhooks')
  OR limit_value IN (0, 1)
);

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, f.feature_code, CASE WHEN p.code IN ('growth', 'pro') THEN 1 ELSE 0 END
  FROM plans p
 CROSS JOIN (VALUES ('api_keys'), ('webhooks')) AS f(feature_code)
 WHERE p.code IN ('free', 'starter', 'growth', 'pro')
ON CONFLICT (plan_id, feature_code)
  DO UPDATE SET limit_value = EXCLUDED.limit_value, updated_at = now();

INSERT INTO plan_versions (plan_id, version, monthly_price_iqd, commission_bps, limits)
SELECT p.id,
       COALESCE((SELECT max(v.version) FROM plan_versions v WHERE v.plan_id = p.id), 0) + 1,
       p.monthly_price_iqd,
       p.commission_bps,
       COALESCE((SELECT jsonb_object_agg(f.feature_code, f.limit_value)
                   FROM plan_features f WHERE f.plan_id = p.id), '{}'::jsonb)
  FROM plans p
 WHERE p.code IN ('free', 'starter', 'growth', 'pro');
