-- ق-516 (الشغلتان 44 و45، ق-391، ق-475) — a merchant's message credit: how many codes his plan
-- gives him each month, and one line for everything that added to it or took from it.
--
-- 1. The month's codes are a term of the plan, beside its orders and products: each plan gets a new
--    version that names them. A version published before them gives what its plan began with
--    (services/message-credit/allowance.ts).
-- 2. `message_credit_entries` is a record: a line is written once. What a code took and was not
--    delivered comes back as a line of its own (`reverses_id`). `store_id` carries no foreign key:
--    the merchant's account outlives a store of his.
--
-- rollback: the released code reads neither the feature nor the table; it ignores a plan feature it
-- does not know.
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
  'integrations',
  'api_keys',
  'webhooks',
  'customer_reliability'
));

INSERT INTO plan_features (plan_id, feature_code, limit_value)
SELECT p.id, 'max_monthly_codes', n.codes
  FROM plans p
  JOIN (VALUES ('free', 20), ('starter', 200), ('growth', 400), ('pro', 800)) AS n(code, codes)
    ON n.code = p.code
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

CREATE TABLE message_credit_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  store_id uuid,
  kind text NOT NULL,
  channel text,
  monthly_delta integer NOT NULL DEFAULT 0,
  extra_delta integer NOT NULL DEFAULT 0,
  code_id uuid,
  reverses_id uuid REFERENCES message_credit_entries(id) ON DELETE RESTRICT,
  amount_iqd integer,
  recorded_by_label text,
  request_id uuid,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT message_credit_entries_kind CHECK (kind IN ('order_code', 'topup', 'returned')),
  CONSTRAINT message_credit_entries_channel CHECK (channel IN ('whatsapp', 'sms')),
  CONSTRAINT message_credit_entries_moves CHECK (monthly_delta <> 0 OR extra_delta <> 0),
  CONSTRAINT message_credit_entries_shape CHECK (CASE kind
    WHEN 'topup' THEN extra_delta > 0 AND monthly_delta = 0 AND amount_iqd >= 0
      AND recorded_by_label IS NOT NULL AND request_id IS NOT NULL
      AND channel IS NULL AND code_id IS NULL AND reverses_id IS NULL
    WHEN 'returned' THEN extra_delta >= 0 AND monthly_delta >= 0 AND reverses_id IS NOT NULL
      AND amount_iqd IS NULL
    ELSE extra_delta <= 0 AND monthly_delta <= 0 AND store_id IS NOT NULL
      AND channel IS NOT NULL AND code_id IS NOT NULL AND reverses_id IS NULL
      AND amount_iqd IS NULL
  END)
);
CREATE INDEX message_credit_entries_merchant_idx
  ON message_credit_entries(merchant_id, created_at DESC, id DESC);
CREATE INDEX message_credit_entries_extra_idx
  ON message_credit_entries(merchant_id) INCLUDE (extra_delta) WHERE extra_delta <> 0;
CREATE INDEX message_credit_entries_topups_idx
  ON message_credit_entries(created_at DESC, id DESC) WHERE kind = 'topup';
CREATE UNIQUE INDEX message_credit_entries_reversed_once ON message_credit_entries(reverses_id);
CREATE UNIQUE INDEX message_credit_entries_request_once
  ON message_credit_entries(merchant_id, request_id);
CREATE TRIGGER message_credit_entries_append_only
  BEFORE UPDATE OR DELETE ON message_credit_entries
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();
-- What comes back comes back to the store it was taken from.
CREATE TRIGGER message_credit_entries_reverses_store
  BEFORE INSERT ON message_credit_entries
  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('message_credit_entries', 'reverses_id');

ALTER TABLE platform_audit_events DROP CONSTRAINT platform_audit_events_action;
ALTER TABLE platform_audit_events ADD CONSTRAINT platform_audit_events_action CHECK (action IN
  ('registration_decided', 'registration_mode_changed', 'merchant_created_manually',
   'merchant_suspended', 'merchant_resumed',
   'subscription_assigned', 'plan_created', 'plan_updated', 'upgrade_request_decided',
   'settlement_created', 'adjustment_created', 'logo_changed', 'logo_cleared',
   'staff_created', 'staff_updated', 'staff_overrides_changed', 'staff_removed',
   'staff_totp_reset', 'contact_details_changed', 'owner_email_changed',
   'service_state_changed', 'capability_state_changed',
   'availability_override_set', 'availability_override_revoked',
   'feature_flag_changed', 'store_status_changed',
   'maintenance_window_scheduled', 'maintenance_window_cancelled',
   'incident_opened', 'incident_updated', 'incident_resolved',
   'setting_changed',
   'support_ticket_replied', 'support_ticket_escalated', 'support_ticket_closed',
   'platform_coupon_created', 'platform_coupon_updated', 'platform_coupon_stores_changed',
   'legal_document_published',
   'conversation_opened', 'conversation_support_replied', 'conversation_escalation_resolved',
   'message_report_decided', 'broadcast_sent',
   'subscription_payment_recorded', 'subscription_payment_corrected',
   'merchant_payment_recorded', 'merchant_payment_corrected',
   'market_content_changed', 'market_wheel_saved', 'market_prize_saved', 'market_win_decided',
   'mail_resent', 'message_credit_added'));
