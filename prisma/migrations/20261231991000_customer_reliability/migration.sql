-- ق-365 — «موثوقيّة الزبون»: the owner's decision. A merchant types a phone and sees how often
-- that number took its parcels across the WHOLE platform — a percentage and counts, never which
-- stores. Exclusive to the top plan («الاحتراف», code `pro`).
--
-- 1. The switch. Unlike the six before it, this one is OPT-IN: closed unless the terms say 1
--    (plans.ts `OPT_IN_SWITCHES`). The others stay open on terms that never mention them so a
--    merchant keeps what he subscribed with; this one shows other stores' outcomes, and a plan
--    version published before it existed must not open it by saying nothing.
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
  'webhooks',
  'customer_reliability'
));
ALTER TABLE plan_features DROP CONSTRAINT plan_features_switch_value;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_switch_value CHECK (
  feature_code NOT IN (
    'custom_domain', 'custom_roles', 'bundles', 'integrations', 'api_keys', 'webhooks',
    'customer_reliability'
  )
  OR limit_value IN (0, 1)
);

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, 'customer_reliability', CASE WHEN p.code = 'pro' THEN 1 ELSE 0 END
  FROM plans p
 WHERE p.code IN ('free', 'starter', 'growth', 'pro')
ON CONFLICT (plan_id, feature_code)
  DO UPDATE SET limit_value = EXCLUDED.limit_value, updated_at = now();

-- Published terms are immutable (phase 30): each plan gets a NEW version carrying the switch.
INSERT INTO plan_versions (plan_id, version, monthly_price_iqd, commission_bps, limits)
SELECT p.id,
       COALESCE((SELECT max(v.version) FROM plan_versions v WHERE v.plan_id = p.id), 0) + 1,
       p.monthly_price_iqd,
       p.commission_bps,
       COALESCE((SELECT jsonb_object_agg(f.feature_code, f.limit_value)
                   FROM plan_features f WHERE f.plan_id = p.id), '{}'::jsonb)
  FROM plans p
 WHERE p.code IN ('free', 'starter', 'growth', 'pro');

-- 2. Every phone a merchant TYPES to look up is written down: who, from which store, when.
--    The daily allowance is counted from these rows, and the owner can answer «who looked this
--    number up». A record shown beside an order the store received is not a lookup — the store
--    did not choose the number — and is not written.
CREATE TABLE customer_reliability_lookups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  actor_kind TEXT NOT NULL,
  actor_id UUID,
  phone_normalized TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT customer_reliability_lookups_actor_kind CHECK (actor_kind IN ('merchant', 'staff')),
  CONSTRAINT customer_reliability_lookups_source CHECK (source IN ('lookup', 'manual_order')),
  CONSTRAINT customer_reliability_lookups_phone_format
    CHECK (phone_normalized ~ '^\+[1-9][0-9]{7,14}$')
);
CREATE INDEX customer_reliability_lookups_store_day_idx
  ON customer_reliability_lookups (store_id, created_at DESC);
