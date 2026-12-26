SET lock_timeout = '5s';
-- ق-529: what the owner's monitoring pages read. A fault is one place that kept failing, with the
-- stores it touched; a try is a wrong sign-in, counted by the hour; a heartbeat is the last time a
-- watcher was seen; an alert is what the owner was told, whether or not it was mailed.
CREATE TABLE platform_faults (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part            text NOT NULL,
  place           text NOT NULL,
  times           integer NOT NULL CHECK (times > 0),
  last_request_id text,
  opened_at       timestamptz(3) NOT NULL,
  last_at         timestamptz(3) NOT NULL CHECK (last_at >= opened_at),
  CONSTRAINT platform_faults_part CHECK
    (part IN ('shop', 'market', 'desk', 'till', 'search', 'mail', 'jobs', 'office'))
);
CREATE INDEX platform_faults_last_idx ON platform_faults (last_at DESC);
CREATE INDEX platform_faults_place_idx ON platform_faults (place, last_at DESC);
CREATE TABLE platform_fault_stores (
  fault_id uuid NOT NULL REFERENCES platform_faults(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  times    integer NOT NULL CHECK (times > 0),
  PRIMARY KEY (fault_id, store_id)
);
CREATE INDEX platform_fault_stores_store_idx ON platform_fault_stores (store_id);
CREATE TABLE platform_sign_in_tries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hour         timestamptz(3) NOT NULL,
  account_kind text NOT NULL,
  account_id   uuid,
  device       text NOT NULL,
  tries        integer NOT NULL CHECK (tries > 0),
  blocked      integer NOT NULL DEFAULT 0 CHECK (blocked >= 0 AND blocked <= tries),
  last_at      timestamptz(3) NOT NULL,
  CONSTRAINT platform_sign_in_tries_kind CHECK
    (account_kind IN ('platform_owner', 'platform_staff', 'merchant', 'staff')),
  CONSTRAINT platform_sign_in_tries_once
    UNIQUE NULLS NOT DISTINCT (hour, account_kind, account_id, device)
);
CREATE TABLE platform_heartbeats (
  kind    text PRIMARY KEY CONSTRAINT platform_heartbeats_kind CHECK (kind IN ('watch', 'jobs')),
  beat_at timestamptz(3) NOT NULL
);
CREATE TABLE platform_alert_log (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind      text NOT NULL,
  detail    text NOT NULL,
  opened_at timestamptz(3) NOT NULL DEFAULT now(),
  closed_at timestamptz(3),
  CONSTRAINT platform_alert_log_kind CHECK
    (kind IN ('outbox_dead_letters', 'outbox_stalled', 'outbox_failing', 'server_faults',
              'backup_late', 'sign_in_tries', 'new_device'))
);
CREATE INDEX platform_alert_log_opened_idx ON platform_alert_log (opened_at DESC);
-- A row is a mail the owner turned off; without one it is sent.
CREATE TABLE platform_alerts_off (
  platform_owner_id uuid NOT NULL REFERENCES platform_owners(id) ON DELETE CASCADE,
  kind              text NOT NULL,
  PRIMARY KEY (platform_owner_id, kind),
  CONSTRAINT platform_alerts_off_kind CHECK (kind IN ('faults', 'copy', 'mail', 'tries', 'back'))
);
-- Which incident told the merchants of a fault: 'fault:<id>', or the kind of an alert.
CREATE TABLE platform_announcements (
  subject     text PRIMARY KEY,
  incident_id uuid NOT NULL UNIQUE REFERENCES incidents(id) ON DELETE CASCADE
);
ALTER TABLE platform_health_alerts DROP CONSTRAINT platform_health_alerts_kind;
ALTER TABLE platform_health_alerts ADD CONSTRAINT platform_health_alerts_kind CHECK
  (kind IN ('outbox_dead_letters', 'outbox_stalled', 'outbox_failing', 'server_faults',
            'backup_late', 'sign_in_tries'));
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
   'mail_resent', 'message_credit_added', 'market_number_freed',
   'platform_devices_ended'));
