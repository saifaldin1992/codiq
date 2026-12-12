-- ق-300 / ق-288 — the price ladder, a little under the competitor's, and the annual form.
--
--   free     0       1 store ·     6 products ·  0 staff ·      9 orders a month ·    50 MB
--   starter  20,000  1 store ·   100 products ·  1 staff ·    300 orders a month ·   500 MB  (new)
--   growth   40,000  2 stores · 1,000 products ·  5 staff ·  3,000 orders a month · 2,048 MB
--   pro      80,000  5 stores · 10,000 products · 20 staff · 30,000 orders a month · 10,240 MB
--
-- No plan charges commission on a store's own orders any more (the market's orders pay the
-- market's rate, migration 20261224090000). Every number stays the owner's to change on his
-- plans screen; this only sets where they start.
--
-- Published terms are immutable (phase 30): each plan gets a NEW version with these terms.
-- A merchant already subscribed keeps the version he subscribed under until it is renewed.

-- ق-288: «شهران مجّاناً» on a year by default; the owner moves it per plan (0–11).
ALTER TABLE plans ADD COLUMN annual_months_free INTEGER NOT NULL DEFAULT 2;
ALTER TABLE plans ADD CONSTRAINT plans_annual_months_free
  CHECK (annual_months_free BETWEEN 0 AND 11);

INSERT INTO plans (code, name, monthly_price_iqd, sort_order)
VALUES ('starter', 'الأساسية', 20000, 2)
ON CONFLICT (code) DO NOTHING;

UPDATE plans SET monthly_price_iqd = 0,     commission_bps = 0, sort_order = 1, updated_at = now() WHERE code = 'free';
UPDATE plans SET monthly_price_iqd = 20000, commission_bps = 0, sort_order = 2, updated_at = now() WHERE code = 'starter';
UPDATE plans SET monthly_price_iqd = 40000, commission_bps = 0, sort_order = 3, updated_at = now() WHERE code = 'growth';
UPDATE plans SET monthly_price_iqd = 80000, commission_bps = 0, sort_order = 4, updated_at = now() WHERE code = 'pro';

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, f.feature_code, f.limit_value
  FROM plans p
  JOIN (VALUES
    ('free',    'max_stores',              1),
    ('free',    'max_products',            6),
    ('free',    'max_staff',               0),
    ('free',    'max_monthly_orders',      9),
    ('free',    'max_image_storage_mb',   50),
    ('starter', 'max_stores',              1),
    ('starter', 'max_products',          100),
    ('starter', 'max_staff',               1),
    ('starter', 'max_monthly_orders',    300),
    ('starter', 'max_image_storage_mb',  500),
    ('growth',  'max_stores',              2),
    ('growth',  'max_products',         1000),
    ('growth',  'max_staff',               5),
    ('growth',  'max_monthly_orders',   3000),
    ('growth',  'max_image_storage_mb', 2048),
    ('pro',     'max_stores',              5),
    ('pro',     'max_products',        10000),
    ('pro',     'max_staff',              20),
    ('pro',     'max_monthly_orders',  30000),
    ('pro',     'max_image_storage_mb', 10240)
  ) AS f(plan_code, feature_code, limit_value) ON f.plan_code = p.code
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
