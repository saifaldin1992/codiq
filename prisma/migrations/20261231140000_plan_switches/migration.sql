-- Ideas study ل-13 — what a plan OPENS, beside what it counts. Four switches ride plan_features
-- as 1 (open) or 0 (locked): a custom domain, custom team roles, bundles, integrations. The basics
-- are in every plan; these four are in «النمو» and «الاحتراف» (and in the trial, which is
-- «النمو»). Every value stays the owner's to change on his plans screen.
--
-- Published terms are immutable (phase 30): each plan gets a NEW version carrying the switches.
-- A merchant already subscribed stays on the version he subscribed under, which does not mention
-- them — and terms that do not mention a switch leave it open — so nothing he uses today closes
-- until he renews.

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
  'integrations'
));
ALTER TABLE plan_features ADD CONSTRAINT plan_features_switch_value CHECK (
  feature_code NOT IN ('custom_domain', 'custom_roles', 'bundles', 'integrations')
  OR limit_value IN (0, 1)
);

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, f.feature_code, CASE WHEN p.code IN ('growth', 'pro') THEN 1 ELSE 0 END
  FROM plans p
 CROSS JOIN (VALUES ('custom_domain'), ('custom_roles'), ('bundles'), ('integrations'))
       AS f(feature_code)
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
