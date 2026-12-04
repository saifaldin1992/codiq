-- Platform legal pages (terms of use, privacy policy, merchant terms): the owner
-- edits them from his dashboard. Every save is a NEW version — what a shopper
-- agreed to on a given day stays readable — and is written to the platform audit
-- log. Until the owner saves one, the public page serves the built-in default.
CREATE TABLE legal_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CONSTRAINT legal_documents_kind CHECK (kind IN ('terms', 'privacy', 'merchant_terms')),
  version integer NOT NULL CONSTRAINT legal_documents_version CHECK (version >= 1),
  title text NOT NULL CONSTRAINT legal_documents_title CHECK (length(title) BETWEEN 1 AND 160),
  body text NOT NULL CONSTRAINT legal_documents_body CHECK (length(body) BETWEEN 1 AND 60000),
  author_label text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT legal_documents_kind_version UNIQUE (kind, version)
);

-- Mirrors PLATFORM_AUDIT_ENTITY_TYPES / PLATFORM_AUDIT_ACTIONS.
ALTER TABLE platform_audit_events DROP CONSTRAINT platform_audit_events_entity_type;
ALTER TABLE platform_audit_events ADD CONSTRAINT platform_audit_events_entity_type CHECK (entity_type IN
  ('merchant', 'plan', 'subscription', 'upgrade_request', 'settlement', 'ledger_adjustment',
   'registration_mode', 'platform_staff', 'brand', 'platform_contact', 'platform_account',
   'service', 'capability', 'availability_override', 'feature_flag', 'store',
   'maintenance_window', 'incident', 'setting', 'support_ticket', 'platform_coupon',
   'legal_document'));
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
   'legal_document_published'));
