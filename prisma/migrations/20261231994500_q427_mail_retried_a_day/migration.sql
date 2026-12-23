-- ق-427 — a message is tried for a day from its first attempt, and the owner can send it again.
--
-- rollback: an unused column, an index, and loosened checks. The released code runs as before.
ALTER TABLE notification_outbox ADD COLUMN first_attempt_at TIMESTAMPTZ(6);

-- The owner's list of what never arrived: a handful of rows out of every mail ever sent.
CREATE INDEX notification_outbox_failed_idx ON notification_outbox (created_at DESC, id DESC)
  WHERE status = 'dead_letter' OR last_outcome = 'no_provider_configured';

ALTER TABLE platform_health_alerts DROP CONSTRAINT platform_health_alerts_kind;
ALTER TABLE platform_health_alerts ADD CONSTRAINT platform_health_alerts_kind
  CHECK (kind IN ('outbox_dead_letters', 'outbox_stalled', 'outbox_failing'));

ALTER TABLE platform_audit_events DROP CONSTRAINT platform_audit_events_entity_type;
ALTER TABLE platform_audit_events ADD CONSTRAINT platform_audit_events_entity_type CHECK (entity_type IN
  ('merchant', 'plan', 'subscription', 'upgrade_request', 'settlement', 'ledger_adjustment',
   'registration_mode', 'platform_staff', 'brand', 'platform_contact', 'platform_account',
   'service', 'capability', 'availability_override', 'feature_flag', 'store',
   'maintenance_window', 'incident', 'setting', 'support_ticket', 'platform_coupon',
   'legal_document', 'conversation', 'platform_broadcast', 'market_content', 'market_wheel', 'mail'));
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
   'mail_resent'));
