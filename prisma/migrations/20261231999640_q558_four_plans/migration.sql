SET lock_timeout = '5s';

-- ق-558 — the plans are four: «المجانية», «باقة 45», «باقة 85» and «المخصصة», whose price and
-- numbers are agreed with each merchant. «باقة 45» is `growth` and «باقة 85» is `pro`: the codes
-- stay, so the free month and every subscription keep theirs. `starter` is archived, not deleted.
--
-- Published terms are immutable (phase 30): each plan sold gets a new version, and a merchant keeps
-- the one he subscribed under until it is renewed. A year paid at once is eight months.
-- 2147483647 is «بلا حد» (shared/plans/limits.ts).
-- rollback: codes and a column the released code never reads, and one event kind.

ALTER TABLE plan_features DROP CONSTRAINT plan_features_code;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_code CHECK (feature_code IN (
  'max_stores',
  'max_products',
  'max_categories',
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
  'customer_reliability',
  'themes',
  'abandoned_cart',
  'card_payment',
  'auto_whatsapp',
  'smart_assistant'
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
    'customer_reliability',
    'themes',
    'abandoned_cart',
    'card_payment',
    'auto_whatsapp',
    'smart_assistant'
  )
  OR limit_value IN (0, 1)
);

-- A plan made for one merchant is assigned from the owner's desk and is not among the prices.
ALTER TABLE plans ADD COLUMN is_listed BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE plans ALTER COLUMN annual_months_free SET DEFAULT 4;

INSERT INTO plans (code, name, monthly_price_iqd, commission_bps, is_active, sort_order, updated_at)
VALUES ('custom', 'المخصصة', 150000, 0, true, 5, now())
ON CONFLICT (code) DO NOTHING;

UPDATE plans SET is_active = false, is_recommended = false, sort_order = 9, updated_at = now()
 WHERE code = 'starter';
UPDATE plans SET is_recommended = false, updated_at = now()
 WHERE is_recommended AND code <> 'growth';
UPDATE plans p
   SET name = n.name, monthly_price_iqd = n.price, sort_order = n.place, annual_months_free = 4,
       is_recommended = (p.code = 'growth' AND p.is_active), updated_at = now()
  FROM (VALUES
    ('free', 'المجانية', 0, 1),
    ('growth', 'باقة 45', 45000, 2),
    ('pro', 'باقة 85', 85000, 3),
    ('custom', 'المخصصة', 150000, 4)
  ) AS n(code, name, price, place)
 WHERE p.code = n.code;

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, n.feature, n.value
  FROM plans p
  JOIN (
    SELECT plan, feature, value
      FROM (VALUES
        ('max_stores', 1, 3, 6),
        ('max_staff', 1, 3, 2147483647),
        ('max_products', 30, 600, 2147483647),
        ('max_categories', 3, 30, 2147483647),
        ('max_monthly_orders', 30, 1600, 2147483647),
        ('max_monthly_codes', 10, 300, 900),
        ('max_image_storage_mb', 600, 5120, 19456),
        ('custom_domain', 0, 1, 1),
        ('custom_roles', 0, 1, 1),
        ('bundles', 0, 1, 1),
        ('social_pixels', 0, 1, 1),
        ('integrations', 0, 1, 1),
        ('api_keys', 0, 0, 1),
        ('webhooks', 0, 0, 1),
        ('customer_reliability', 0, 1, 1),
        ('themes', 0, 1, 1),
        ('abandoned_cart', 0, 1, 1),
        ('card_payment', 0, 1, 1),
        ('auto_whatsapp', 0, 1, 1),
        ('smart_assistant', 0, 1, 1)
      ) AS row(feature, free, growth, pro)
      CROSS JOIN LATERAL (VALUES
        ('free', row.free), ('growth', row.growth), ('pro', row.pro), ('custom', row.pro)
      ) AS each(plan, value)
  ) AS n ON n.plan = p.code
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
 WHERE p.code IN ('free', 'growth', 'pro', 'custom');

-- The free month is followed by a week with the same features: a month begun before has it too.
UPDATE merchant_subscriptions s
   SET ends_at = s.ends_at + interval '7 days', updated_at = now()
  FROM plans p
 WHERE p.id = s.plan_id AND p.code = 'growth' AND s.status = 'active' AND s.ends_at IS NOT NULL;

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('platform.natural_use_passed', 'operational',
   'ق-558: تاجر على باقة بلا حد طلبات تجاوز الاستعمال الطبيعي هذا الشهر، تصل المالك.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'subscription.features_stopping',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received', 'platform.natural_use_passed'
    )
  );
