SET lock_timeout = '5s';

-- ق-560 — the till's sales are counted in «المجانية»: ninety in a month over all his stores. The
-- other plans sell without a limit. Published terms are immutable (phase 30), so each plan on sale
-- gets a new version; terms that say nothing of it count nothing.
-- 2147483647 is «بلا حد» (shared/plans/limits.ts).
-- rollback: a code the released code never reads, and two event kinds.

ALTER TABLE plan_features DROP CONSTRAINT plan_features_code;
ALTER TABLE plan_features ADD CONSTRAINT plan_features_code CHECK (feature_code IN (
  'max_stores',
  'max_products',
  'max_categories',
  'max_staff',
  'max_monthly_orders',
  'max_monthly_sales',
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

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT id, 'max_monthly_sales', CASE WHEN code = 'free' THEN 90 ELSE 2147483647 END
  FROM plans
 WHERE is_active
ON CONFLICT (plan_id, feature_code) DO NOTHING;

INSERT INTO plan_versions (plan_id, version, monthly_price_iqd, commission_bps, limits)
SELECT v.plan_id, v.version + 1, v.monthly_price_iqd, v.commission_bps,
       v.limits || jsonb_build_object('max_monthly_sales', f.limit_value)
  FROM plans p
  JOIN LATERAL (
    SELECT * FROM plan_versions WHERE plan_id = p.id ORDER BY version DESC LIMIT 1) v ON true
  JOIN plan_features f ON f.plan_id = p.id AND f.feature_code = 'max_monthly_sales'
 WHERE p.is_active AND NOT v.limits ? 'max_monthly_sales';

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.sales_near', 'operational',
   'ق-560: بقيت للكاشير 20 بيعة من بيعات الشهر في باقة التاجر.', 100),
  ('subscription.sales_last', 'operational',
   'ق-560: بقيت للكاشير 5 بيعات من بيعات الشهر في باقة التاجر.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'subscription.sales_near', 'subscription.sales_last',
      'subscription.features_stopping', 'subscription.plan_fit',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received', 'platform.natural_use_passed'
    )
  );
