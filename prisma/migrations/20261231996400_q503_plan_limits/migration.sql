SET lock_timeout = '5s';

-- ق-503 (ق-390) — what the plans sell from here on: 1,500 orders a month on «النمو» and 3,000 on
-- «الاحتراف» (300 on «الأساسية», as before), and three free months in a year paid at once. The
-- recommended plan is «النمو» until the owner picks another.
--
-- Published terms are immutable (phase 30): the two plans get a new version, and a merchant keeps
-- the one he subscribed under until it is renewed.
-- rollback: none needed; no column changes its type, and the version before reads any number.

ALTER TABLE plans ALTER COLUMN annual_months_free SET DEFAULT 3;
UPDATE plans SET annual_months_free = 3, updated_at = now() WHERE annual_months_free = 2;

UPDATE plan_features f SET limit_value = n.orders, updated_at = now()
  FROM plans p JOIN (VALUES ('growth', 1500), ('pro', 3000)) AS n(code, orders) ON n.code = p.code
 WHERE f.plan_id = p.id AND f.feature_code = 'max_monthly_orders';

INSERT INTO plan_versions (plan_id, version, monthly_price_iqd, commission_bps, limits)
SELECT p.id,
       COALESCE((SELECT max(v.version) FROM plan_versions v WHERE v.plan_id = p.id), 0) + 1,
       p.monthly_price_iqd,
       p.commission_bps,
       COALESCE((SELECT jsonb_object_agg(f.feature_code, f.limit_value)
                   FROM plan_features f WHERE f.plan_id = p.id), '{}'::jsonb)
  FROM plans p
 WHERE p.code IN ('growth', 'pro');

UPDATE plans SET is_recommended = true, updated_at = now()
 WHERE code = 'growth' AND is_active
   AND NOT EXISTS (SELECT 1 FROM plans other WHERE other.is_recommended);
