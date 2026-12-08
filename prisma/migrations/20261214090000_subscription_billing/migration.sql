-- Phase 30 (ق-269, ق-272): a paid subscription knows until when it is paid, and what that makes it.
--   current    paid through a date still ahead (or not billed: a free plan, a trial, a legacy row);
--   past_due   the date passed, inside the seven days of grace;
--   suspended  grace ran out: shoppers see the store in maintenance, the merchant's dashboard works.
-- Collection is manual until a payment gateway exists (25أ): the owner records each payment.
ALTER TABLE merchant_subscriptions
  ADD COLUMN paid_through     timestamptz,
  ADD COLUMN billing_state    text NOT NULL DEFAULT 'current',
  ADD COLUMN billing_state_at timestamptz;
ALTER TABLE merchant_subscriptions ADD CONSTRAINT merchant_subscriptions_billing_state
  CHECK (billing_state IN ('current', 'past_due', 'suspended'));
-- Only a billed subscription can fall behind.
ALTER TABLE merchant_subscriptions ADD CONSTRAINT merchant_subscriptions_billing_needs_date
  CHECK (billing_state = 'current' OR paid_through IS NOT NULL);
CREATE INDEX merchant_subscriptions_billing_idx ON merchant_subscriptions (paid_through)
  WHERE status = 'active' AND paid_through IS NOT NULL;

-- Every payment the owner records. Append-only: a mistake is corrected by the next row, never erased.
CREATE TABLE subscription_payments (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id      uuid NOT NULL REFERENCES merchant_subscriptions(id) ON DELETE RESTRICT,
  merchant_id          uuid NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  amount_iqd           integer NOT NULL,
  months               integer NOT NULL,
  paid_through_before  timestamptz,
  paid_through_after   timestamptz NOT NULL,
  recorded_by_label    text NOT NULL,
  note                 text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_payments_amount CHECK (amount_iqd >= 0),
  CONSTRAINT subscription_payments_months CHECK (months BETWEEN 1 AND 12),
  CONSTRAINT subscription_payments_forward
    CHECK (paid_through_before IS NULL OR paid_through_after > paid_through_before),
  CONSTRAINT subscription_payments_note CHECK (note IS NULL OR char_length(note) <= 300)
);
CREATE INDEX subscription_payments_merchant_idx
  ON subscription_payments (merchant_id, created_at DESC);
CREATE INDEX subscription_payments_subscription_idx ON subscription_payments (subscription_id);

-- Every change of billing state, and why. Append-only.
CREATE TABLE subscription_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id  uuid NOT NULL REFERENCES merchant_subscriptions(id) ON DELETE RESTRICT,
  merchant_id      uuid NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  from_state       text NOT NULL,
  to_state         text NOT NULL,
  reason           text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_events_states CHECK (
    from_state IN ('current', 'past_due', 'suspended')
    AND to_state IN ('current', 'past_due', 'suspended') AND from_state <> to_state),
  CONSTRAINT subscription_events_reason
    CHECK (reason IN ('payment', 'payment_due', 'grace_over'))
);
CREATE INDEX subscription_events_merchant_idx ON subscription_events (merchant_id, created_at DESC);
CREATE INDEX subscription_events_subscription_idx ON subscription_events (subscription_id);

CREATE OR REPLACE FUNCTION codiq_subscription_billing_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only (ق-269)', TG_TABLE_NAME;
END $$;
CREATE TRIGGER subscription_payments_immutable BEFORE UPDATE OR DELETE ON subscription_payments
  FOR EACH ROW EXECUTE FUNCTION codiq_subscription_billing_immutable();
CREATE TRIGGER subscription_events_immutable BEFORE UPDATE OR DELETE ON subscription_events
  FOR EACH ROW EXECUTE FUNCTION codiq_subscription_billing_immutable();

-- ---------------------------------------------------------------- التدقيق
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
   'message_report_decided', 'broadcast_sent', 'subscription_payment_recorded'));
