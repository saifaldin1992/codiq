-- ق-410 — a subscription payment says how and when the money came, is recorded once, and can be
-- corrected.
--
-- 1. `method` and `paid_at` are what the merchant did; `created_at` stays when it was written down.
-- 2. `request_id` is the press of the button: a repeat finds the first one. `anchor_day_before` is
--    the due day the payment replaced, so a correction can put it back.
-- 3. A correction is a record of its own beside the payment, one per payment.
ALTER TABLE "subscription_payments"
  ADD COLUMN "method" text NOT NULL DEFAULT 'other',
  ADD COLUMN "paid_at" timestamptz(3),
  ADD COLUMN "request_id" uuid,
  ADD COLUMN "anchor_day_before" smallint;
ALTER TABLE "subscription_payments" DISABLE TRIGGER "subscription_payments_immutable";
UPDATE "subscription_payments" SET "paid_at" = "created_at";
ALTER TABLE "subscription_payments" ENABLE TRIGGER "subscription_payments_immutable";
ALTER TABLE "subscription_payments" ALTER COLUMN "paid_at" SET DEFAULT now();
ALTER TABLE "subscription_payments" ALTER COLUMN "paid_at" SET NOT NULL;
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_method" CHECK ("method" IN
  ('cash', 'zaincash', 'asiahawala', 'fib', 'qicard', 'bank_transfer', 'other'));
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_anchor_day"
  CHECK ("anchor_day_before" BETWEEN 1 AND 31);
CREATE UNIQUE INDEX "subscription_payments_request_once"
  ON "subscription_payments" ("merchant_id", "request_id");

CREATE TABLE "subscription_payment_corrections" (
  "id"                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_id"        uuid NOT NULL REFERENCES "subscription_payments" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason"            text NOT NULL,
  "recorded_by_label" text NOT NULL,
  "created_at"        timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT "subscription_payment_corrections_reason" CHECK (char_length("reason") BETWEEN 3 AND 300)
);
CREATE UNIQUE INDEX "subscription_payment_corrections_once"
  ON "subscription_payment_corrections" ("payment_id");
CREATE TRIGGER subscription_payment_corrections_append_only
  BEFORE UPDATE OR DELETE ON "subscription_payment_corrections"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only();

ALTER TABLE "subscription_events" DROP CONSTRAINT "subscription_events_reason";
ALTER TABLE "subscription_events" ADD CONSTRAINT "subscription_events_reason"
  CHECK ("reason" IN ('payment', 'payment_due', 'grace_over', 'payment_corrected'));

ALTER TABLE "platform_audit_events" DROP CONSTRAINT "platform_audit_events_action";
ALTER TABLE "platform_audit_events" ADD CONSTRAINT "platform_audit_events_action" CHECK ("action" IN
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
   'merchant_payment_recorded', 'merchant_payment_corrected'));
